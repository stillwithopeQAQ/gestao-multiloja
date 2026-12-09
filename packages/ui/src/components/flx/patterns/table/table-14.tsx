'use client'

import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@workspace/ui/components/pagination'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@workspace/ui/components/table'
import { cn } from '@workspace/ui/lib/utils'
import { Button } from '@workspace/ui/components/button'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table'

type Product = {
  sku: string
  name: string
  stock: number
  price: string
}

const data: Product[] = Array.from({ length: 28 }, (_, index) => ({
  sku: `SKU-${(index + 1).toString().padStart(4, '0')}`,
  name: `Product ${index + 1}`,
  stock: ((index * 37) % 200) + 1,
  price: `$${(((index * 13) % 90) + 9).toFixed(2)}`,
}))

const columns: ColumnDef<Product>[] = [
  {
    accessorKey: 'sku',
    header: 'SKU',
    cell: ({ row }) => (
      <span className="font-mono text-xs">{row.getValue('sku')}</span>
    ),
  },
  {
    accessorKey: 'name',
    header: 'Name',
    cell: ({ row }) => (
      <span className="font-medium">{row.getValue('name')}</span>
    ),
  },
  {
    accessorKey: 'stock',
    header: () => <div className="text-right">Stock</div>,
    cell: ({ row }) => (
      <div className="text-muted-foreground text-right tabular-nums">
        {row.getValue('stock')}
      </div>
    ),
  },
  {
    accessorKey: 'price',
    header: () => <div className="text-right">Price</div>,
    cell: ({ row }) => (
      <div className="text-right tabular-nums">{row.getValue('price')}</div>
    ),
  },
]

export function Table14Pagination({ page, pages, onChange, label, previous, next }: {
  page: number
  pages: number
  onChange: (page: number) => void
  label: string
  previous: string
  next: string
}) {
  return (
    <Pagination aria-label={label} className="mx-0 w-auto">
      <PaginationContent>
        <PaginationItem>
          <Button variant="outline" size="icon-sm" aria-label={previous} disabled={page === 0} onClick={() => onChange(page - 1)}>
            <ChevronLeft />
          </Button>
        </PaginationItem>
        <PaginationItem className="px-1 text-sm tabular-nums" aria-live="polite">{page + 1} / {pages}</PaginationItem>
        <PaginationItem>
          <Button variant="outline" size="icon-sm" aria-label={next} disabled={page + 1 >= pages} onClick={() => onChange(page + 1)}>
            <ChevronRight />
          </Button>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  )
}

export function Table14() {
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 6 } },
  })

  const pageIndex = table.getState().pagination.pageIndex
  const pageCount = table.getPageCount()

  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              href="#"
              aria-disabled={!table.getCanPreviousPage()}
              className={cn(
                !table.getCanPreviousPage() && 'pointer-events-none opacity-50',
              )}
              onClick={(event) => {
                event.preventDefault()
                table.previousPage()
              }}
            />
          </PaginationItem>
          {Array.from({ length: pageCount }, (_, index) => (
            <PaginationItem key={index}>
              <PaginationLink
                href="#"
                isActive={index === pageIndex}
                className="tabular-nums"
                onClick={(event) => {
                  event.preventDefault()
                  table.setPageIndex(index)
                }}
              >
                {index + 1}
              </PaginationLink>
            </PaginationItem>
          ))}
          <PaginationItem>
            <PaginationNext
              href="#"
              aria-disabled={!table.getCanNextPage()}
              className={cn(
                !table.getCanNextPage() && 'pointer-events-none opacity-50',
              )}
              onClick={(event) => {
                event.preventDefault()
                table.nextPage()
              }}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}
