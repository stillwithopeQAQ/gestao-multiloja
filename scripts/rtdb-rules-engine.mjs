import vm from "node:vm";

export const SERVER_TIMESTAMP_SENTINEL = Object.freeze({ ".sv": "timestamp" });

function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

function splitPath(p) {
  return String(p || "")
    .split("/")
    .filter(Boolean);
}

function getAt(tree, segments) {
  let cur = tree;
  for (const s of segments) {
    if (cur == null || typeof cur !== "object" || !Object.prototype.hasOwnProperty.call(cur, s)) {
      return null;
    }
    cur = cur[s];
  }
  return cur === undefined ? null : cur;
}

function setAt(tree, segments, value) {
  if (segments.length === 0) {
    return value == null ? {} : clone(value);
  }
  const copy = tree && typeof tree === "object" ? tree : {};
  let cur = copy;
  for (let i = 0; i < segments.length - 1; i++) {
    const s = segments[i];
    if (cur[s] == null || typeof cur[s] !== "object") cur[s] = {};
    cur = cur[s];
  }
  const last = segments[segments.length - 1];
  if (value === null || value === undefined) {
    delete cur[last];
  } else {
    cur[last] = clone(value);
  }
  // Prune empty intermediate objects like real RTDB
  pruneEmpty(copy, segments.slice(0, -1));
  return copy;
}

function pruneEmpty(tree, segments) {
  for (let len = segments.length; len > 0; len--) {
    const parentSegs = segments.slice(0, len - 1);
    const key = segments[len - 1];
    const parent = parentSegs.length ? getAt(tree, parentSegs) : tree;
    if (parent && typeof parent === "object" && parent[key] && typeof parent[key] === "object") {
      if (Object.keys(parent[key]).length === 0) {
        delete parent[key];
      }
    }
  }
}

function resolveSentinels(value, nowMs) {
  if (value === null || value === undefined || typeof value !== "object") return value;
  if (value[".sv"] === "timestamp") return nowMs;
  if (Array.isArray(value)) return value.map((v) => resolveSentinels(v, nowMs));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = resolveSentinels(v, nowMs);
  }
  return out;
}

class RuleDataSnapshot {
  constructor(rootTree, segments) {
    this._root = rootTree;
    this._segments = segments;
  }

  _raw() {
    return getAt(this._root, this._segments);
  }

  val() {
    const v = this._raw();
    return v === undefined ? null : clone(v);
  }

  exists() {
    const v = this._raw();
    return v !== null && v !== undefined;
  }

  child(childPath) {
    const extra = splitPath(childPath);
    return new RuleDataSnapshot(this._root, this._segments.concat(extra));
  }

  parent() {
    if (this._segments.length === 0) return new RuleDataSnapshot(this._root, []);
    return new RuleDataSnapshot(this._root, this._segments.slice(0, -1));
  }

  hasChild(childPath) {
    return this.child(childPath).exists();
  }

  hasChildren(children) {
    const v = this._raw();
    if (v === null || v === undefined || typeof v !== "object") return false;
    if (!children) return Object.keys(v).length > 0;
    return children.every((c) => this.hasChild(c));
  }

  isString() {
    return typeof this._raw() === "string";
  }

  isNumber() {
    const v = this._raw();
    return typeof v === "number" && Number.isFinite(v);
  }

  isBoolean() {
    return typeof this._raw() === "boolean";
  }
}

function wrapStringValue(v) {
  return v;
}

/**
 * Evaluates a Firebase RTDB security rule expression in a sandboxed VM context.
 */
function evalRuleExpr(expr, ctx) {
  if (typeof expr === "boolean") return expr;
  if (typeof expr !== "string") return false;
  // RTDB strings support .matches(/regex/) and .length
  const sandbox = {
    auth: ctx.auth ? clone(ctx.auth) : null,
    now: ctx.now,
    root: ctx.root,
    data: ctx.data,
    newData: ctx.newData,
    ...ctx.wildcards,
  };
  // Provide String.prototype.matches inside VM realm via wrapper prelude
  const wrapped = `
    if (!String.prototype.matches) {
      Object.defineProperty(String.prototype, 'matches', {
        value: function(re) { return re instanceof RegExp ? re.test(String(this)) : new RegExp(re).test(String(this)); },
        configurable: true
      });
    }
    Boolean(${expr});
  `;
  try {
    return Boolean(vm.runInNewContext(wrapped, sandbox, { timeout: 100 }));
  } catch {
    return false;
  }
}

/**
 * Finds the matching chain of rule nodes for a path, capturing $wildcard bindings.
 */
function resolveRuleChain(rulesRoot, segments) {
  const chain = [];
  let node = rulesRoot;
  const wildcards = {};
  chain.push({ node, segments: [], wildcards: { ...wildcards } });
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!node || typeof node !== "object") {
      node = null;
      chain.push({ node: null, segments: segments.slice(0, i + 1), wildcards: { ...wildcards } });
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(node, seg) && !seg.startsWith(".")) {
      node = node[seg];
    } else {
      const wildcardKey = Object.keys(node).find((k) => k.startsWith("$"));
      if (wildcardKey) {
        wildcards[wildcardKey] = seg;
        node = node[wildcardKey];
      } else {
        node = null;
      }
    }
    chain.push({ node, segments: segments.slice(0, i + 1), wildcards: { ...wildcards } });
  }
  return chain;
}

function collectWriteTargets(baseSegments, value) {
  // Returns all leaf and intermediate paths being written under baseSegments
  const targets = [baseSegments];
  if (value !== null && value !== undefined && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      const childSegs = baseSegments.concat([k]);
      targets.push(...collectWriteTargets(childSegs, v));
    }
  }
  return targets;
}

export class RtdbRulesEngine {
  constructor(rulesJson, initialData = {}) {
    if (!rulesJson || !rulesJson.rules) {
      throw new Error("Invalid RTDB rules JSON: missing top-level 'rules' object.");
    }
    this.rulesRoot = rulesJson.rules;
    this.data = clone(initialData) || {};
  }

  getRawData() {
    return clone(this.data);
  }

  setRawData(newTree) {
    this.data = clone(newTree) || {};
  }

  canRead(pathStr, auth, nowMs = Date.now()) {
    const segments = splitPath(pathStr);
    const chain = resolveRuleChain(this.rulesRoot, segments);
    const rootSnap = new RuleDataSnapshot(this.data, []);
    // RTDB .read rules cascade downward (OR): if ANY ancestor or target allows .read, read is allowed.
    for (const step of chain) {
      if (!step.node || step.node[".read"] === undefined) continue;
      const dataSnap = new RuleDataSnapshot(this.data, step.segments);
      const ok = evalRuleExpr(step.node[".read"], {
        auth,
        now: nowMs,
        root: rootSnap,
        data: dataSnap,
        newData: dataSnap,
        wildcards: step.wildcards,
      });
      if (ok) return true;
    }
    return false;
  }

  read(pathStr, auth, nowMs = Date.now()) {
    if (!this.canRead(pathStr, auth, nowMs)) {
      const err = new Error(`PERMISSION_DENIED: read denied at /${splitPath(pathStr).join("/")}`);
      err.code = "PERMISSION_DENIED";
      throw err;
    }
    return clone(getAt(this.data, splitPath(pathStr)));
  }

  /**
   * Evaluates write authorization (.write OR-cascade) and ALL .validate rules (AND-cascade)
   * on the proposed nextTree (supports atomic multi-path updates!).
   */
  _validateSinglePath(pathSegments, prevTree, nextTree, auth, nowMs) {
    const chain = resolveRuleChain(this.rulesRoot, pathSegments);
    const rootSnap = new RuleDataSnapshot(prevTree, []);

    // 1. Check .write (OR-cascade from root down to pathSegments)
    let writeAllowed = false;
    for (const step of chain) {
      if (!step.node || step.node[".write"] === undefined) continue;
      const dataSnap = new RuleDataSnapshot(prevTree, step.segments);
      const newDataSnap = new RuleDataSnapshot(nextTree, step.segments);
      if (
        evalRuleExpr(step.node[".write"], {
          auth,
          now: nowMs,
          root: rootSnap,
          data: dataSnap,
          newData: newDataSnap,
          wildcards: step.wildcards,
        })
      ) {
        writeAllowed = true;
        break;
      }
    }
    if (!writeAllowed) {
      return { ok: false, reason: `write rule denied at /${pathSegments.join("/")}` };
    }

    // 2. Check .validate (AND-cascade for every non-null node along the path and written subtree)
    const writtenVal = getAt(nextTree, pathSegments);
    const targets = collectWriteTargets(pathSegments, writtenVal);
    // Also validate ancestors of pathSegments (RTDB validates every ancestor of a non-null write)
    const checked = new Set();
    for (let i = 1; i <= pathSegments.length; i++) {
      const anc = pathSegments.slice(0, i);
      const key = anc.join("/");
      if (!checked.has(key)) {
        checked.add(key);
        const ancVal = getAt(nextTree, anc);
        if (ancVal !== null && ancVal !== undefined) {
          const ancChain = resolveRuleChain(this.rulesRoot, anc);
          const leaf = ancChain[ancChain.length - 1];
          if (leaf?.node && leaf.node[".validate"] !== undefined) {
            const ok = evalRuleExpr(leaf.node[".validate"], {
              auth,
              now: nowMs,
              root: rootSnap,
              data: new RuleDataSnapshot(prevTree, anc),
              newData: new RuleDataSnapshot(nextTree, anc),
              wildcards: leaf.wildcards,
            });
            if (!ok) {
              return { ok: false, reason: `validate rule denied at /${anc.join("/")}` };
            }
          }
        }
      }
    }

    for (const segs of targets) {
      const key = segs.join("/");
      if (checked.has(key)) continue;
      checked.add(key);
      const val = getAt(nextTree, segs);
      if (val === null || val === undefined) continue;
      const tChain = resolveRuleChain(this.rulesRoot, segs);
      const leaf = tChain[tChain.length - 1];
      if (leaf?.node && leaf.node[".validate"] !== undefined) {
        const ok = evalRuleExpr(leaf.node[".validate"], {
          auth,
          now: nowMs,
          root: rootSnap,
          data: new RuleDataSnapshot(prevTree, segs),
          newData: new RuleDataSnapshot(nextTree, segs),
          wildcards: leaf.wildcards,
        });
        if (!ok) {
          return { ok: false, reason: `validate rule denied at /${segs.join("/")}` };
        }
      }
    }

    return { ok: true };
  }

  write(pathStr, rawValue, auth, nowMs = Date.now()) {
    const segments = splitPath(pathStr);
    const resolvedVal = resolveSentinels(clone(rawValue), nowMs);
    const nextTree = setAt(clone(this.data), segments, resolvedVal);
    const res = this._validateSinglePath(segments, this.data, nextTree, auth, nowMs);
    if (!res.ok) {
      const err = new Error(`PERMISSION_DENIED: ${res.reason}`);
      err.code = "PERMISSION_DENIED";
      throw err;
    }
    this.data = nextTree;
    return resolvedVal;
  }

  /**
   * Atomic multi-path update (matches Firebase RTDB ref(basePath).update(map)).
   * All paths succeed together or NONE are applied.
   */
  update(basePathStr, updatesMap, auth, nowMs = Date.now()) {
    const baseSegs = splitPath(basePathStr);
    let nextTree = clone(this.data);
    const resolvedEntries = [];
    for (const [relPath, rawVal] of Object.entries(updatesMap || {})) {
      const fullSegs = baseSegs.concat(splitPath(relPath));
      const resolvedVal = resolveSentinels(clone(rawVal), nowMs);
      nextTree = setAt(nextTree, fullSegs, resolvedVal);
      resolvedEntries.push({ fullSegs, resolvedVal });
    }
    for (const { fullSegs } of resolvedEntries) {
      const res = this._validateSinglePath(fullSegs, this.data, nextTree, auth, nowMs);
      if (!res.ok) {
        const err = new Error(`PERMISSION_DENIED: ${res.reason}`);
        err.code = "PERMISSION_DENIED";
        throw err;
      }
    }
    this.data = nextTree;
    return true;
  }

  transaction(pathStr, updateFn, auth, nowMs = Date.now()) {
    // RTDB transaction requires read + write permission
    const current = this.read(pathStr, auth, nowMs);
    const nextVal = updateFn(clone(current));
    if (nextVal === undefined) {
      return { committed: false, value: current };
    }
    const saved = this.write(pathStr, nextVal, auth, nowMs);
    return { committed: true, value: saved };
  }
}
