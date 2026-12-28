export const formatINR = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);

export const formatCompactINR = (n) => {
  const value = Number(n) || 0;
  if (value >= 100000) return `₹${(value / 100000).toFixed(2)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(1)}k`;
  return formatINR(value);
};

export const humanize = (s) =>
  String(s || "")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase())
    .replace(/\b(ai|rag|upi|csv|id|inr|ops)\b/gi, (m) => m.toUpperCase());

export const shortTime = (iso) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const DEMO_IDS = [
  { id: "TXN_DEMO_RETRY_SUCCESS", label: "Retry success" },
  { id: "TXN_DEMO_POLICY_BLOCK", label: "Policy block" },
  { id: "TXN_DEMO_HIGH_VALUE", label: "High value" },
  { id: "TXN_DEMO_AI_FALLBACK", label: "AI fallback" },
  { id: "TXN_DEMO_OPTED_OUT", label: "Opted out" },
  { id: "TXN_DEMO_EXPIRED", label: "Window expired" },
];

export function exportTransactionsCSV(rows) {
  const headers = [
    "transactionId",
    "customerId",
    "customerName",
    "amount",
    "currency",
    "paymentMethod",
    "failureReason",
    "status",
    "recoveryStatus",
    "recoveredAmount",
    "retryCount",
    "scenario",
    "recommendedChannel",
    "optimalRetryWindow",
  ];
  const escape = (val) => {
    const str = String(val ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `payrecover-cases-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
