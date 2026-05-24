import type {
  ReportColumn,
  ReportResult,
  ReportRow
} from "@/lib/reports";

const summaryLabels: Array<{
  key: keyof ReportResult["summary"];
  label: string;
  suffix?: string;
}> = [
  { key: "totalRevenue", label: "总收入" },
  { key: "checkInCount", label: "入住数" },
  { key: "checkOutCount", label: "退房数" },
  { key: "reservationCount", label: "预订数" },
  { key: "occupancyRate", label: "入住率", suffix: "%" },
  { key: "depositBalance", label: "押金余额" },
  { key: "refundAmount", label: "退款金额" },
  { key: "supplementAmount", label: "补收金额" }
];

export function buildReportExcel(result: ReportResult) {
  const rows: string[][] = [
    ["报表名称", result.title],
    ["日期范围", `${result.filters.startDate} 至 ${result.filters.endDate}`],
    ["生成时间", formatDateTime(new Date())],
    [],
    ["核心汇总", ""],
    ...summaryLabels.map((item) => [
      item.label,
      `${formatSummaryValue(result.summary[item.key], item.key)}${item.suffix ?? ""}`
    ]),
    [],
    result.columns.map((column) => column.label),
    ...result.rows.map((row) =>
      result.columns.map((column) => formatCell(row, column))
    )
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:html="http://www.w3.org/TR/REC-html40">
  <Worksheet ss:Name="${escapeXml(result.title.slice(0, 24) || "报表")}">
    <Table>
      ${rows.map(renderRow).join("\n      ")}
    </Table>
  </Worksheet>
</Workbook>`;
}

export function buildReportExcelFilename(result: ReportResult) {
  const safeTitle = result.title.replace(/[\\/:*?"<>|]/g, "");
  return `${safeTitle}_${result.filters.startDate}_${result.filters.endDate}.xls`;
}

function renderRow(values: string[]) {
  if (values.length === 0) {
    return "<Row/>";
  }

  return `<Row>${values.map(renderCell).join("")}</Row>`;
}

function renderCell(value: string) {
  const isNumber = value !== "" && !Number.isNaN(Number(value));
  return `<Cell><Data ss:Type="${isNumber ? "Number" : "String"}">${escapeXml(value)}</Data></Cell>`;
}

function formatCell(row: ReportRow, column: ReportColumn) {
  const value = row[column.key];

  if (value === null || value === undefined || value === "") {
    return "";
  }

  if (column.type === "currency") {
    return moneyValue(value);
  }

  if (column.type === "percent") {
    return `${Number(value).toFixed(2)}%`;
  }

  return String(value);
}

function formatSummaryValue(
  value: string | number | boolean | null,
  key: keyof ReportResult["summary"]
) {
  if (key === "occupancyRate") {
    return Number(value ?? 0).toFixed(2);
  }

  if (
    key === "totalRevenue" ||
    key === "depositBalance" ||
    key === "refundAmount" ||
    key === "supplementAmount"
  ) {
    return moneyValue(value);
  }

  return String(value ?? 0);
}

function moneyValue(value: string | number | boolean | null) {
  return Number(value ?? 0).toFixed(2);
}

function formatDateTime(value: Date) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(value);
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
