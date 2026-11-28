import {
  DataGrid,
  type GridColDef,
  type GridRowId,
  type GridRowSelectionModel,
  type GridValidRowModel,
} from "@mui/x-data-grid";

export type Column<R extends GridValidRowModel> = GridColDef<R>;

type ServerPaging = {
  total: number;
  /** Zero-based page. */
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
};

type Props<R extends GridValidRowModel> = {
  /** Read by screen readers as the grid's name. */
  label: string;
  rows: readonly R[];
  columns: Column<R>[];
  getRowId?: (row: R) => GridRowId;
  /** Shown in the grid when there are no rows. */
  empty?: string;
  onRowClick?: (row: R) => void;
  /** Client-side paging. The footer is hidden when every row fits on one page. */
  pageSize?: number;
  /** Server-side paging: the API returns one page, and `total` counts every row. */
  server?: ServerPaging;
  loading?: boolean;
  /** Checkbox selection, controlled by the caller. */
  selection?: { ids: readonly GridRowId[]; onChange: (ids: GridRowId[]) => void };
  /** Rows grow to fit their content (wrapped text, inputs), instead of one line each. */
  autoRowHeight?: boolean;
};

// Colours come from the theme tokens in index.css, so the grid matches the rest of the app.
const SX = {
  border: 0,
  fontFamily: "inherit",
  fontSize: "0.875rem",
  color: "var(--color-ink-900)",
  "--DataGrid-rowBorderColor": "var(--color-line)",
  "--DataGrid-containerBackground": "transparent",
  "& .MuiDataGrid-columnHeaders": { borderBottom: "1px solid var(--color-line)" },
  "& .MuiDataGrid-columnHeaderTitle": {
    fontSize: "0.75rem",
    fontWeight: 500,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    color: "var(--color-ink-400)",
  },
  "& .MuiDataGrid-cell": { display: "flex", alignItems: "center" },
  "& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within, & .MuiDataGrid-columnHeader:focus, & .MuiDataGrid-columnHeader:focus-within":
    { outline: "2px solid var(--color-brand-500)", outlineOffset: "-2px" },
  "& .MuiDataGrid-row:hover": { backgroundColor: "color-mix(in srgb, var(--color-page) 60%, transparent)" },
  "& .MuiDataGrid-row.Mui-selected, & .MuiDataGrid-row.Mui-selected:hover": { backgroundColor: "var(--color-brand-50)" },
  "& .MuiCheckbox-root.Mui-checked, & .MuiCheckbox-root.MuiCheckbox-indeterminate": { color: "var(--color-brand-500)" },
  "& .MuiDataGrid-footerContainer": { borderTop: "1px solid var(--color-line)" },
  "& .MuiDataGrid-overlay": { color: "var(--color-ink-400)" },
} as const;

/**
 * The app's table: an MUI X Data Grid with the app's colours. Columns sort on click (client-side paging only), rows can
 * open on click, and long lists page in the footer. Used for every data table; the import page's column-mapping form
 * keeps a plain table, since every row holds a dropdown.
 */
export default function DataTable<R extends GridValidRowModel>({
  label,
  rows,
  columns,
  getRowId,
  empty = "No rows.",
  onRowClick,
  pageSize = 10,
  server,
  loading = false,
  selection,
  autoRowHeight = false,
}: Props<R>) {
  const paged = server ? true : rows.length > pageSize;
  const selectionModel: GridRowSelectionModel | undefined = selection
    ? { type: "include", ids: new Set(selection.ids) }
    : undefined;

  return (
    <DataGrid
      aria-label={label}
      rows={rows}
      columns={columns.map((c) => ({ flex: c.width ? undefined : 1, minWidth: 90, ...c, ...(server ? { sortable: false } : {}) }))}
      getRowId={getRowId}
      autoHeight
      density="standard"
      rowHeight={48}
      columnHeaderHeight={40}
      getRowHeight={autoRowHeight ? () => "auto" : undefined}
      disableColumnMenu
      disableRowSelectionOnClick
      loading={loading}
      onRowClick={onRowClick ? (p) => onRowClick(p.row) : undefined}
      hideFooter={!paged}
      pagination={paged || undefined}
      pageSizeOptions={[server?.pageSize ?? pageSize]}
      {...(server
        ? {
            paginationMode: "server" as const,
            rowCount: server.total,
            paginationModel: { page: server.page, pageSize: server.pageSize },
            onPaginationModelChange: (m: { page: number }) => server.onPageChange(m.page),
          }
        : { initialState: { pagination: { paginationModel: { page: 0, pageSize } } } })}
      checkboxSelection={Boolean(selection)}
      rowSelectionModel={selectionModel}
      onRowSelectionModelChange={
        selection
          ? (m) => {
              // "Select all" may come back as "every row except these"; the caller gets plain ids either way.
              const id = (r: R) => (getRowId ? getRowId(r) : (r.id as GridRowId));
              selection.onChange(m.type === "include" ? [...m.ids] : rows.map(id).filter((i) => !m.ids.has(i)));
            }
          : undefined
      }
      localeText={{ noRowsLabel: empty }}
      sx={{
        ...SX,
        ...(onRowClick ? { "& .MuiDataGrid-row": { cursor: "pointer" } } : {}),
        ...(autoRowHeight ? { "& .MuiDataGrid-cell": { display: "flex", alignItems: "center", py: 1.5 } } : {}),
      }}
    />
  );
}
