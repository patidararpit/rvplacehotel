export const policeRegisterColumns = [
  "NAME",
  "COMING FROM",
  "C.IN DATE",
  "PURPOSE",
  "MOBILE NO.",
  "ID NO.",
  "ROOM NO.",
  "GOING TO",
  "C.OUT DATE",
];

export function registerDate(value: unknown): string {
  if (!value) return "-";
  const date = new Date(String(value));
  if (!Number.isFinite(date.getTime())) return "-";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.day}-${parts.month}-${parts.year} ${parts.hour}:${parts.minute}`;
}

export function registerCells(row: Record<string, unknown>): string[] {
  return [
    String(row.name || "-"),
    String(row.arrivingFrom || row.address || "-"),
    row.actualCheckIn
      ? registerDate(row.actualCheckIn)
      : row.bookingStatus === "BOOKED"
        ? `Planned: ${registerDate(row.checkInDate)}`
        : registerDate(row.checkInDate),
    String(row.purpose || "-"),
    String(row.mobile || "-"),
    String(row.idProofNumber || "-"),
    Array.isArray(row.rooms)
      ? row.rooms.join(", ") || "-"
      : String(row.roomNumber || "-"),
    String(row.destination || "-"),
    row.actualCheckOut
      ? registerDate(row.actualCheckOut)
      : row.bookingStatus === "CHECKED_IN"
        ? "Currently Staying"
        : row.bookingStatus === "CHECKED_OUT"
          ? "Departure not recorded"
          : "-",
  ];
}

export function printGuestRegister(
  rows: Record<string, unknown>[],
  hotel: string,
  branch: string,
  range: string,
) {
  const frame = document.createElement("iframe");
  frame.title = "Police Report print";
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    throw new Error("Print preview is unavailable");
  }
  const style = doc.createElement("style");
  style.textContent =
    "@page{size:A4 landscape;margin:10mm}body{font:11px Arial;color:#000}h1{font-size:18px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;padding:5px;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}";
  doc.head.append(style);
  doc.title = "Police Report";
  for (const text of [hotel, branch, "Police Report", range]) {
    const heading = doc.createElement(text === hotel ? "h1" : "p");
    heading.textContent = text;
    doc.body.append(heading);
  }
  const table = doc.createElement("table");
  const head = table.createTHead().insertRow();
  for (const label of policeRegisterColumns) {
    const cell = doc.createElement("th");
    cell.textContent = label;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const value of registerCells(row)) tr.insertCell().textContent = value;
  }
  doc.body.append(table);
  win.addEventListener("afterprint", () => frame.remove(), { once: true });
  window.setTimeout(() => {
    win.focus();
    win.print();
  }, 100);
}

export function guestRegisterCSV(rows: Record<string, unknown>[]): string {
  const columns = [
    "branchName",
    "bookingNumber",
    "roomNumber",
    "bookingStatus",
    "checkInDate",
    "checkOutDate",
    "guestType",
    "name",
    "mobile",
    "gender",
    "address",
    "idProofType",
    "idProofNumber",
    "actualCheckIn",
    "actualCheckOut",
    "arrivingFrom",
    "destination",
    "purpose",
    "transport",
    "missingIdentification",
  ];
  const cell = (value: unknown) => {
    let text = value == null ? "" : String(value);
    // Neutralize spreadsheet formulas in guest-controlled text.
    if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return (
    "\uFEFF" +
    [
      [...policeRegisterColumns, ...columns].join(","),
      ...rows.map((row) =>
        [
          ...registerCells(row).map(cell),
          ...columns.map((column) => cell(row[column])),
        ].join(","),
      ),
    ].join("\r\n")
  );
}

// Export the currently displayed report, including its summaries and filtered page.
export function exportDisplayedReport(container: HTMLElement, title: string) {
  const content = container.cloneNode(true) as HTMLElement;
  content
    .querySelectorAll(
      "button, form, input, select, textarea, [data-report-controls], .print\\:hidden",
    )
    .forEach((node) => node.remove());
  const lines: string[][] = [
    [title],
    ["Displayed report data (current filters and page)"],
  ];
  const visit = (node: Element) => {
    if (node.tagName === "TABLE") {
      for (const row of node.querySelectorAll("tr"))
        lines.push(
          Array.from(
            row.querySelectorAll("th,td"),
            (cell) => (cell as HTMLElement).innerText || cell.textContent || "",
          ),
        );
      lines.push([]);
      return;
    }
    if (!node.children.length) {
      const value = node.textContent?.trim();
      if (value) lines.push([value]);
      return;
    }
    // Preserve text nodes between nested report labels and values.
    for (const child of node.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) visit(child as Element);
      else if (child.textContent?.trim())
        lines.push([child.textContent.trim()]);
    }
  };
  visit(content);
  const cell = (value: string) => {
    const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + lines.map((row) => row.map(cell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8;" },
    ),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[^a-z0-9]+/gi, "-")}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printDisplayedReport(container: HTMLElement, title: string) {
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    throw new Error("Print preview is unavailable");
  }
  doc.title = title;
  const style = doc.createElement("style");
  style.textContent =
    "@page{size:A4 landscape;margin:10mm}body{font:11px Arial;color:#000}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #888;padding:5px;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}svg,button,form,input,select,textarea,[data-report-controls],.print\\:hidden{display:none!important}";
  doc.head.append(style);
  const heading = doc.createElement("h1");
  heading.textContent = title;
  doc.body.append(heading);
  const content = container.cloneNode(true) as HTMLElement;
  content
    .querySelectorAll(
      "button,form,input,select,textarea,svg,[data-report-controls],.print\\:hidden",
    )
    .forEach((node) => node.remove());
  doc.body.append(content);
  win.addEventListener("afterprint", () => frame.remove(), { once: true });
  window.setTimeout(() => {
    win.focus();
    win.print();
  }, 100);
}

export function printBookingRegistration(
  booking: Record<string, unknown>,
  customer: Record<string, unknown>,
  room: Record<string, unknown>,
  hotel: Record<string, unknown>,
) {
  const frame = document.createElement("iframe");
  frame.title = "Booking registration print";
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(frame);
  const doc = frame.contentDocument,
    win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    throw new Error("Print preview is unavailable");
  }
  const style = doc.createElement("style");
  style.textContent =
    "@page{size:A4;margin:16mm}body{font:12px Arial;color:#111}h1{font-size:22px}h2{font-size:16px;margin-top:24px}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #aaa;padding:8px;text-align:left}tr{break-inside:avoid}.signatures{display:flex;gap:40px;margin-top:60px;break-inside:avoid}.signature{flex:1;border-top:1px solid #222;padding-top:10px;min-height:60px}img{max-width:140px;max-height:75px;object-fit:contain}";
  doc.head.append(style);
  doc.title = `Booking ${String(booking.bookingNumber || "")}`;
  let logo: HTMLImageElement | undefined;
  if (
    typeof hotel.logo === "string" &&
    /^(https?:|data:image\/|\/)/.test(hotel.logo)
  ) {
    logo = doc.createElement("img");
    logo.src = hotel.logo;
    logo.alt = String(hotel.hotelName || "Hotel");
    doc.body.append(logo);
  }
  const heading = (text: string, tag = "h2") => {
    const node = doc.createElement(tag);
    node.textContent = text;
    doc.body.append(node);
  };
  const table = (labels: string[], rows: unknown[][]) => {
    const node = doc.createElement("table");
    const header = node.createTHead().insertRow();
    for (const label of labels) {
      const cell = doc.createElement("th");
      cell.textContent = label;
      header.append(cell);
    }
    const body = node.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      for (const value of row)
        tr.insertCell().textContent = value == null ? "—" : String(value);
    }
    doc.body.append(node);
  };
  heading(String(hotel.hotelName || "Hotel"), "h1");
  if (hotel.address) heading(String(hotel.address), "p");
  heading("Booking / Guest Registration");
  table(
    ["Booking reference", "Room", "Booking status"],
    [[booking.bookingNumber, room?.roomNumber, booking.bookingStatus]],
  );
  table(
    [
      "Scheduled check-in",
      "Scheduled check-out",
      "Actual check-in",
      "Actual check-out",
    ],
    [
      [
        registerDate(booking.checkInDate),
        registerDate(booking.checkOutDate),
        registerDate(booking.actualCheckIn),
        registerDate(booking.actualCheckOut),
      ],
    ],
  );
  const additional = Array.isArray(booking.additionalCustomers)
    ? (booking.additionalCustomers as Record<string, unknown>[])
    : [];
  heading("Guest information");
  table(
    ["Guest name", "Mobile", "ID type / number", "Address"],
    [customer || {}, ...additional].map((guest) => [
      guest.name,
      guest.mobile,
      `${guest.idProofType || ""} ${guest.idProofNumber || ""}`,
      guest.address || customer?.address || "—",
    ]),
  );
  const travel = (booking.travelDetails || {}) as Record<string, unknown>;
  table(
    ["Coming from", "Going to", "Purpose", "Transport"],
    [
      [
        travel.arrivingFrom || customer?.address,
        travel.destination,
        travel.purpose,
        travel.transport,
      ],
    ],
  );
  const bill = (booking.bill || {}) as Record<string, unknown>;
  const amount = (value: unknown) =>
    Number(value || 0).toLocaleString("en-IN", {
      style: "currency",
      currency: "INR",
    });
  heading("Payment details");
  table(
    ["Booking / bill total", "Advance / paid", "Pending"],
    [
      [
        amount(bill.grandTotal ?? booking.totalAmount),
        amount(bill.paidAmount ?? booking.paidAmount),
        amount(bill.pendingAmount ?? booking.pendingAmount),
      ],
    ],
  );
  const signatures = doc.createElement("div");
  signatures.className = "signatures";
  for (const text of [
    "Customer signature — Date: __________________",
    "Hotel staff signature — Date: __________________",
  ]) {
    const area = doc.createElement("div");
    area.className = "signature";
    area.textContent = text;
    signatures.append(area);
  }
  doc.body.append(signatures);
  win.addEventListener("afterprint", () => frame.remove(), { once: true });
  const ready =
    logo && !logo.complete
      ? new Promise<void>((resolve) => {
          logo!.onload = () => resolve();
          logo!.onerror = () => resolve();
        })
      : Promise.resolve();
  void Promise.race([
    ready,
    new Promise((resolve) => window.setTimeout(resolve, 2000)),
  ]).then(() => {
    win.focus();
    win.print();
  });
}
