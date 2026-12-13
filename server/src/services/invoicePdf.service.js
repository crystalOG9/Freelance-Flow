const PDFDocument = require('pdfkit');

const COLORS = {
  stone: '#F4F5F7',
  stoneMuted: '#EAECEF',
  stoneBorder: '#E2E5EB',
  surface: '#FFFFFF',
  white: '#FFFFFF',
  graphite: '#292D35',
  graphiteMuted: '#5A6270',
  graphiteSubtle: '#78808F',
  cobalt: '#E05547',
  cobaltTint: '#FFF1EF',
  cobaltBorder: '#FFC1B8',
  success: '#15803D',
  successBg: '#ECFDF5',
  warning: '#B45309',
  warningBg: '#FFFBEB',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
};

function sanitizePdfText(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  const cleaned = String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
  return cleaned || fallback;
}

function formatCurrency(cents, currency = 'USD') {
  const safeCurrency = /^[A-Z]{3}$/.test(String(currency || '')) ? currency : 'USD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency,
    }).format((Number(cents) || 0) / 100);
  } catch {
    return `$${((Number(cents) || 0) / 100).toFixed(2)}`;
  }
}

function formatStatusMeta(status) {
  switch (status) {
    case 'PAID':
      return { label: 'Paid', fg: COLORS.success, bg: COLORS.successBg };
    case 'PARTIAL':
      return { label: 'Partially Paid', fg: COLORS.cobalt, bg: COLORS.cobaltTint };
    case 'VOID':
      return { label: 'Void', fg: COLORS.danger, bg: COLORS.dangerBg };
    case 'ISSUED':
    case 'DRAFT':
    default:
      return { label: 'Unpaid', fg: COLORS.warning, bg: COLORS.warningBg };
  }
}

function formatTaxLabel(taxRateBps) {
  const bps = Number(taxRateBps) || 0;
  if (bps === 0) return 'Tax (0%)';
  const pct = (bps / 100).toFixed(bps % 100 === 0 ? 0 : 2);
  return `Tax (${pct}%)`;
}

function formatDurationHms(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = sec % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

function formatCompactHours(totalSeconds) {
  const sec = Math.max(0, Number(totalSeconds) || 0);
  return `${(sec / 3600).toFixed(2)} hrs`;
}

const ONES = [
  'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function chunkToWords(num) {
  const parts = [];
  const hundreds = Math.floor(num / 100);
  const rem = num % 100;
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (rem >= 20) {
    const tenWord = TENS[Math.floor(rem / 10)];
    const oneDigit = rem % 10;
    parts.push(oneDigit > 0 ? `${tenWord}-${ONES[oneDigit]}` : tenWord);
  } else if (rem > 0) {
    parts.push(ONES[rem]);
  }
  return parts.join(' ');
}

function integerToWords(n) {
  const safe = Math.max(0, Math.floor(Number(n) || 0));
  if (safe === 0) return 'Zero';
  const scales = ['', 'Thousand', 'Million', 'Billion'];
  let value = safe;
  let scaleIdx = 0;
  const segments = [];
  while (value > 0 && scaleIdx < scales.length) {
    const chunk = value % 1000;
    if (chunk > 0) {
      const words = chunkToWords(chunk);
      segments.unshift(scales[scaleIdx] ? `${words} ${scales[scaleIdx]}` : words);
    }
    value = Math.floor(value / 1000);
    scaleIdx += 1;
  }
  return segments.join(' ');
}

function formatAmountInWords(minorUnits, currency = 'USD') {
  const safeMinor = Math.max(0, Math.round(Number(minorUnits) || 0));
  const major = Math.floor(safeMinor / 100);
  const cents = safeMinor % 100;
  const safeCur = /^[A-Z]{3}$/.test(String(currency || '')) ? currency : 'USD';
  const currencyUnit =
    safeCur === 'USD' ? (major === 1 ? 'Dollar' : 'Dollars') :
    safeCur === 'EUR' ? (major === 1 ? 'Euro' : 'Euros') :
    safeCur === 'GBP' ? (major === 1 ? 'Pound' : 'Pounds') :
    safeCur;
  const suffix = ['USD', 'EUR', 'GBP'].includes(safeCur) ? ` (${safeCur})` : '';
  return `${integerToWords(major)} ${currencyUnit} and ${String(cents).padStart(2, '0')}/100${suffix}`;
}

function deriveProjectTitle(item) {
  const explicit = sanitizePdfText(item.project_title);
  if (explicit) return explicit;
  const desc = sanitizePdfText(item.description);
  const colonIdx = desc.indexOf(':');
  if (colonIdx > 1 && colonIdx < 48) {
    return desc.slice(0, colonIdx).trim();
  }
  return 'General Consulting';
}

function aggregateProjects(items, subtotalMinor) {
  const map = new Map();
  for (const item of items) {
    const title = deriveProjectTitle(item);
    const sec = Math.max(0, Number(item.duration_seconds) || 0);
    const amount = Number(item.amount_minor) || 0;
    const rate = Number(item.hourly_rate_minor) || 0;

    if (!map.has(title)) {
      map.set(title, {
        projectTitle: title,
        entryCount: 0,
        totalSeconds: 0,
        totalAmountMinor: 0,
        rates: new Set(),
      });
    }
    const group = map.get(title);
    group.entryCount += 1;
    group.totalSeconds += sec;
    group.totalAmountMinor += amount;
    if (rate > 0) group.rates.add(rate);
  }

  const baseSubtotal = subtotalMinor > 0 ? subtotalMinor : Array.from(map.values()).reduce((s, g) => s + g.totalAmountMinor, 0);

  return Array.from(map.values()).map(group => {
    const sharePct = baseSubtotal > 0 ? Math.round((group.totalAmountMinor / baseSubtotal) * 1000) / 10 : 0;
    const singleRate = group.rates.size === 1 ? Array.from(group.rates)[0] : null;
    const avgRateMinor =
      singleRate !== null
        ? singleRate
        : group.totalSeconds > 0
          ? Math.round((group.totalAmountMinor * 3600) / group.totalSeconds)
          : 0;
    return {
      ...group,
      sharePct,
      singleRate,
      avgRateMinor,
    };
  });
}

function resolveDateRangeLabel(invoice, items) {
  if (invoice.date_range_start && invoice.date_range_end) {
    return `${invoice.date_range_start} to ${invoice.date_range_end}`;
  }
  if (invoice.date_range_start) return `From ${invoice.date_range_start}`;
  if (invoice.date_range_end) return `Through ${invoice.date_range_end}`;

  const dates = (items || [])
    .map(item => (item.work_date ? String(item.work_date).slice(0, 10) : null))
    .filter(Boolean)
    .sort();
  if (dates.length === 0) return sanitizePdfText(invoice.issue_date);
  if (dates[0] === dates[dates.length - 1]) return dates[0];
  return `${dates[0]} to ${dates[dates.length - 1]}`;
}

function drawBrandMark(doc, x, y) {
  doc.roundedRect(x, y, 40, 40, 9).fillColor('#292D35').fill();
  doc.roundedRect(x + 9, y + 9, 22, 6, 3).fillColor('#F4F5F7').fill();
  doc.roundedRect(x + 9, y + 18, 17, 6, 3).fillColor('#FF786B').fill();
  doc.roundedRect(x + 9, y + 27, 10, 5, 2.5).fillColor('#FFC1B8').fill();
}

function drawSectionHeader(doc, x, y, width, title, rightNote) {
  doc.roundedRect(x, y + 1, 3.5, 11, 1.5).fillColor(COLORS.cobalt).fill();
  doc.font('Helvetica-Bold').fontSize(9.2).fillColor(COLORS.graphite);
  doc.text(title, x + 9, y + 0.5, { width: width * 0.62 });
  if (rightNote) {
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.graphiteSubtle);
    doc.text(rightNote, x + width * 0.45, y + 1.5, { width: width * 0.55, align: 'right' });
  }
  return y + 17;
}

function drawProjectTableHeader(doc, left, startY, contentWidth) {
  doc.roundedRect(left, startY, contentWidth, 23, 4).fillColor(COLORS.stoneMuted).fill();
  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.graphite);
  doc.text('PROJECT NAME', left + 10, startY + 7.5, { width: 170 });
  doc.text('ENTRIES', left + 184, startY + 7.5, { width: 42, align: 'right' });
  doc.text('TIME WORKED (HMS / HRS)', left + 230, startY + 7.5, { width: 124, align: 'right' });
  doc.text('RATE', left + 358, startY + 7.5, { width: 58, align: 'right' });
  doc.text('SUBTOTAL & SHARE', left + 420, startY + 7.5, { width: contentWidth - 428, align: 'right' });
  return startY + 25;
}

function drawLineItemsHeader(doc, left, startY, contentWidth) {
  doc.roundedRect(left, startY, contentWidth, 24, 4).fillColor(COLORS.graphite).fill();
  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.stone);
  doc.text('#', left + 8, startY + 8, { width: 18 });
  doc.text('DESCRIPTION & PROJECT', left + 28, startY + 8, { width: 194 });
  doc.text('WORK DATE', left + 226, startY + 8, { width: 62 });
  doc.text('TIME WORKED', left + 292, startY + 8, { width: 80, align: 'right' });
  doc.text('RATE', left + 376, startY + 8, { width: 56, align: 'right' });
  doc.text('LINE TOTAL', left + 436, startY + 8, { width: contentWidth - 444, align: 'right' });
  return startY + 26;
}

/**
 * Generates an executive FreelanceFlow PDF Buffer in Cloud / Graphite / Coral.
 */
function generateInvoicePdfBuffer(invoice, items = [], options = {}) {
  return new Promise((resolve, reject) => {
    try {
      const marginX = 42;
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 44, left: marginX, right: marginX, bottom: 48 },
        compress: options.compress !== undefined ? options.compress : true,
        bufferPages: true,
        info: {
          Title: `Invoice ${sanitizePdfText(invoice.invoice_number)}`,
          Author: sanitizePdfText(invoice.seller_name || 'FreelanceFlow'),
          Subject: `Invoice for ${sanitizePdfText(invoice.client_name || 'Client')}`,
          Creator: 'FreelanceFlow SaaS Billing Engine',
        },
      });

      const chunks = [];
      doc.on('data', chunk => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width;
      const pageHeight = doc.page.height;
      const left = marginX;
      const contentWidth = pageWidth - left * 2;
      const currency = /^[A-Z]{3}$/.test(String(invoice.currency || '')) ? invoice.currency : 'USD';
      const safeItems = Array.isArray(items) ? items : [];

      let totalSeconds = 0;
      let computedItemsSubtotal = 0;
      safeItems.forEach(item => {
        totalSeconds += Math.max(0, Number(item.duration_seconds) || 0);
        computedItemsSubtotal += Number(item.amount_minor) || 0;
      });

      const rawSubtotal =
        invoice.subtotal_minor !== undefined && invoice.subtotal_minor !== null
          ? Number(invoice.subtotal_minor)
          : 0;
      const subtotalMinor =
        rawSubtotal > 0
          ? rawSubtotal
          : computedItemsSubtotal > 0
            ? computedItemsSubtotal
            : Number(invoice.total_amount_minor) || 0;

      const discountMinor = Math.max(0, Number(invoice.discount_minor) || 0);
      const taxableBaseMinor = Math.max(0, subtotalMinor - discountMinor);
      const taxRateBps = Math.max(0, Number(invoice.tax_rate_bps) || 0);
      const taxAmountMinor = Math.max(0, Number(invoice.tax_amount_minor) || 0);
      const totalAmountMinor = Number(invoice.total_amount_minor) || Math.max(0, taxableBaseMinor + taxAmountMinor);
      const paidAmountMinor =
        invoice.status === 'PAID'
          ? totalAmountMinor
          : Math.max(0, Number(invoice.paid_amount_minor) || 0);
      const balanceDueMinor = Math.max(0, totalAmountMinor - paidAmountMinor);

      const projectGroups = aggregateProjects(safeItems, subtotalMinor);
      const statusMeta = formatStatusMeta(invoice.status);
      const periodLabel = resolveDateRangeLabel(invoice, safeItems);

      // 1. Cloud Top Brand Header Band + Coral Accent Line
      doc.rect(0, 0, pageWidth, 114).fillColor(COLORS.stone).fill();
      doc.rect(0, 114, pageWidth, 2.5).fillColor('#FF786B').fill();

      drawBrandMark(doc, left, 24);
      doc.font('Helvetica-Bold').fontSize(18.5).fillColor(COLORS.graphite);
      doc.text('Freelance', left + 50, 24, { continued: true });
      doc.fillColor(COLORS.cobalt).text('Flow');
      doc.font('Helvetica').fontSize(9.2).fillColor(COLORS.graphiteMuted);
      doc.text(
        sanitizePdfText(invoice.seller_business || invoice.seller_name, 'FreelanceFlow'),
        left + 50,
        46,
        { width: 255 }
      );
      if (invoice.seller_email) {
        doc.font('Helvetica').fontSize(8.2).fillColor(COLORS.graphiteSubtle);
        doc.text(sanitizePdfText(invoice.seller_email), left + 50, 61, { width: 255 });
      }

      // Right Invoice Title + Number + Status Badge
      doc.font('Helvetica-Bold').fontSize(23).fillColor(COLORS.graphite);
      doc.text('INVOICE', pageWidth - left - 190, 21, { width: 190, align: 'right' });

      doc.font('Helvetica-Bold').fontSize(11.5).fillColor(COLORS.cobalt);
      doc.text(
        sanitizePdfText(invoice.invoice_number),
        pageWidth - left - 190,
        47,
        { width: 190, align: 'right' }
      );

      const badgeW = 104;
      const badgeX = pageWidth - left - badgeW;
      const badgeY = 67;
      doc.roundedRect(badgeX, badgeY, badgeW, 20, 10).fillColor(statusMeta.bg).fill();
      doc.roundedRect(badgeX, badgeY, badgeW, 20, 10).lineWidth(0.75).strokeColor(statusMeta.fg).stroke();
      doc.font('Helvetica-Bold').fontSize(8.4).fillColor(statusMeta.fg);
      doc.text(statusMeta.label.toUpperCase(), badgeX, badgeY + 5.5, {
        width: badgeW,
        align: 'center',
      });

      doc.font('Helvetica').fontSize(8.2).fillColor(COLORS.graphiteSubtle);
      doc.text(`Currency: ${currency}`, pageWidth - left - 140, 93, { width: 140, align: 'right' });

      // 2. Executive 4-Card KPI Strip
      let cursorY = 126;
      const kpiGap = 11;
      const kpiW = (contentWidth - kpiGap * 3) / 4;
      const primaryTimeValue =
        totalSeconds >= 60 ? formatCompactHours(totalSeconds) : formatDurationHms(totalSeconds);
      const primaryTimeSub =
        totalSeconds >= 60
          ? `${formatDurationHms(totalSeconds)} tracked`
          : `${formatCompactHours(totalSeconds)} (${totalSeconds}s)`;
      const primaryProjectLabel =
        projectGroups.length === 1
          ? projectGroups[0].projectTitle
          : `${safeItems.length} logged ${safeItems.length === 1 ? 'session' : 'sessions'}`;

      const kpiCards = [
        {
          label: 'PROJECTS BILLED',
          value: `${projectGroups.length} ${projectGroups.length === 1 ? 'Project' : 'Projects'}`,
          sub: primaryProjectLabel,
          accent: COLORS.graphite,
        },
        {
          label: 'TOTAL TIME WORKED',
          value: primaryTimeValue,
          sub: primaryTimeSub,
          accent: COLORS.graphite,
        },
        {
          label: 'INVOICE TOTAL',
          value: formatCurrency(totalAmountMinor, currency),
          sub: `${safeItems.length} ${safeItems.length === 1 ? 'line item' : 'line items'} · ${currency}`,
          accent: COLORS.cobalt,
        },
        {
          label: balanceDueMinor === 0 && invoice.status === 'PAID' ? 'SETTLED STATUS' : 'BALANCE DUE',
          value: formatCurrency(balanceDueMinor, currency),
          sub:
            balanceDueMinor === 0 && invoice.status === 'PAID'
              ? 'Paid in full'
              : `Due ${sanitizePdfText(invoice.due_date || 'On Receipt')}`,
          accent: balanceDueMinor === 0 && invoice.status === 'PAID' ? COLORS.success : COLORS.graphite,
        },
      ];

      kpiCards.forEach((card, idx) => {
        const kx = left + idx * (kpiW + kpiGap);
        doc.roundedRect(kx, cursorY, kpiW, 54, 6).fillColor(COLORS.white).fill();
        doc.roundedRect(kx, cursorY, kpiW, 54, 6).lineWidth(0.75).strokeColor(COLORS.stoneBorder).stroke();
        doc.font('Helvetica-Bold').fontSize(7.4).fillColor(COLORS.graphiteSubtle);
        doc.text(card.label, kx + 10, cursorY + 8, { width: kpiW - 20, lineBreak: false });
        doc.font('Helvetica-Bold').fontSize(12).fillColor(card.accent);
        doc.text(card.value, kx + 10, cursorY + 21, { width: kpiW - 20, ellipsis: true, lineBreak: false });
        doc.font('Helvetica').fontSize(7.8).fillColor(COLORS.graphiteMuted);
        doc.text(card.sub, kx + 10, cursorY + 38, { width: kpiW - 20, ellipsis: true, lineBreak: false });
      });

      cursorY += 65;

      // 3. Three-Column Parties & Billing Scope Cards
      const colGap = 12;
      const cardW = (contentWidth - colGap * 2) / 3;
      const cardH = 82;

      const infoCards = [
        {
          heading: 'FROM',
          lines: [
            { text: sanitizePdfText(invoice.seller_name, 'Freelancer'), bold: true },
            ...(invoice.seller_business ? [{ text: sanitizePdfText(invoice.seller_business) }] : []),
            { text: sanitizePdfText(invoice.seller_email, 'Not provided') },
          ],
        },
        {
          heading: 'BILLED TO',
          lines: [
            { text: sanitizePdfText(invoice.client_name, 'Client'), bold: true },
            { text: sanitizePdfText(invoice.client_contact, 'No billing contact') },
            { text: `Currency: ${currency}` },
          ],
        },
        {
          heading: 'INVOICE DETAILS',
          lines: [
            { text: `Issue Date: ${sanitizePdfText(invoice.issue_date)}`, bold: true },
            { text: `Due Date: ${sanitizePdfText(invoice.due_date || 'On Receipt')}` },
            { text: `Work Period: ${periodLabel}` },
          ],
        },
      ];

      infoCards.forEach((card, idx) => {
        const cx = left + idx * (cardW + colGap);
        doc.roundedRect(cx, cursorY, cardW, cardH, 6).fillColor(COLORS.surface).fill();
        doc.roundedRect(cx, cursorY, cardW, cardH, 6).lineWidth(0.75).strokeColor(COLORS.stoneBorder).stroke();

        doc.font('Helvetica-Bold').fontSize(7.6).fillColor(COLORS.graphiteSubtle);
        doc.text(card.heading, cx + 12, cursorY + 10, { width: cardW - 24 });

        let lineY = cursorY + 25;
        card.lines.forEach(line => {
          doc
            .font(line.bold ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(line.bold ? 9.8 : 8.5)
            .fillColor(line.bold ? COLORS.graphite : COLORS.graphiteMuted);
          doc.text(line.text, cx + 12, lineY, { width: cardW - 24, ellipsis: true, lineBreak: false });
          lineY += line.bold ? 16 : 14;
        });
      });

      cursorY += cardH + 14;

      // 4. Project Hours & Effort Breakdown Table
      cursorY = drawSectionHeader(
        doc,
        left,
        cursorY,
        contentWidth,
        'PROJECT HOURS & WORK SUMMARY',
        `${projectGroups.length} ${projectGroups.length === 1 ? 'project' : 'projects'} · ${formatHmsLabel(totalSeconds)}`
      );
      cursorY = drawProjectTableHeader(doc, left, cursorY, contentWidth);

      projectGroups.forEach((proj, idx) => {
        const rowH = 32;
        if (cursorY + rowH > pageHeight - 60) {
          doc.addPage();
          cursorY = drawProjectTableHeader(doc, left, 44, contentWidth);
        }

        if (idx % 2 === 1) {
          doc.rect(left, cursorY, contentWidth, rowH).fillColor(COLORS.surface).fill();
        }

        const timeLabel = `${formatDurationHms(proj.totalSeconds)} (${formatCompactHours(proj.totalSeconds)})`;
        const rateLabel = proj.singleRate !== null
          ? `${formatCurrency(proj.avgRateMinor, currency)}/hr`
          : `~${formatCurrency(proj.avgRateMinor, currency)}/hr`;
        const totalShareLabel = `${formatCurrency(proj.totalAmountMinor, currency)} (${proj.sharePct.toFixed(0)}%)`;

        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.graphite);
        doc.text(proj.projectTitle, left + 10, cursorY + 6, { width: 170, ellipsis: true, lineBreak: false });

        // Compact share bar beneath project name
        const barW = 132;
        const fillW = Math.max(4, Math.round((barW * Math.min(100, proj.sharePct)) / 100));
        doc.roundedRect(left + 10, cursorY + 21.5, barW, 3.5, 1.5).fillColor(COLORS.stone).fill();
        doc.roundedRect(left + 10, cursorY + 21.5, fillW, 3.5, 1.5).fillColor(COLORS.cobalt).fill();

        doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.graphiteMuted);
        doc.text(String(proj.entryCount), left + 184, cursorY + 10.5, { width: 42, align: 'right', lineBreak: false });
        doc.font('Helvetica-Bold').fillColor(COLORS.graphite);
        doc.text(timeLabel, left + 230, cursorY + 10.5, { width: 124, align: 'right', lineBreak: false });
        doc.font('Helvetica').fillColor(COLORS.graphiteMuted);
        doc.text(rateLabel, left + 358, cursorY + 10.5, { width: 58, align: 'right', lineBreak: false });
        doc.font('Helvetica-Bold').fillColor(COLORS.graphite);
        doc.text(totalShareLabel, left + 420, cursorY + 10.5, { width: contentWidth - 428, align: 'right', lineBreak: false });

        doc
          .moveTo(left, cursorY + rowH)
          .lineTo(left + contentWidth, cursorY + rowH)
          .lineWidth(0.5)
          .strokeColor(COLORS.stoneBorder)
          .stroke();

        cursorY += rowH;
      });

      cursorY += 14;

      // 5. Itemized Time & Billable Services Table
      if (cursorY + 66 > pageHeight - 60) {
        doc.addPage();
        cursorY = 44;
      }

      cursorY = drawSectionHeader(
        doc,
        left,
        cursorY,
        contentWidth,
        'ITEMIZED TIME & BILLABLE SERVICES',
        `${safeItems.length} ${safeItems.length === 1 ? 'billable entry' : 'billable entries'} · ${periodLabel}`
      );
      cursorY = drawLineItemsHeader(doc, left, cursorY, contentWidth);

      safeItems.forEach((item, index) => {
        const sec = Math.max(0, Number(item.duration_seconds) || 0);
        const projectLabel = deriveProjectTitle(item);
        const rawDesc = sanitizePdfText(item.description, 'Billable work session');
        const projectPrefix = projectLabel ? `${projectLabel}:` : '';
        const descText =
          projectPrefix && rawDesc.toLowerCase().startsWith(projectPrefix.toLowerCase())
            ? rawDesc.slice(projectPrefix.length).trim() || rawDesc
            : rawDesc;
        const workDate = sanitizePdfText(
          item.work_date ? String(item.work_date).slice(0, 10) : invoice.issue_date
        );
        const hoursStr = formatCompactHours(sec);
        const hmsStr = `${formatDurationHms(sec)} (${sec.toLocaleString()}s)`;
        const rateStr = `${formatCurrency(item.hourly_rate_minor, currency)}/hr`;
        const amountStr = formatCurrency(item.amount_minor, currency);

        doc.font('Helvetica-Bold').fontSize(9.2);
        const descHeight = doc.heightOfString(descText, { width: 194 });
        const rowH = Math.max(34, descHeight + 20);

        if (cursorY + rowH > pageHeight - 70) {
          doc.addPage();
          cursorY = drawLineItemsHeader(doc, left, 44, contentWidth);
        }

        if (index % 2 === 1) {
          doc.rect(left, cursorY, contentWidth, rowH).fillColor(COLORS.surface).fill();
        }

        doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.graphiteSubtle);
        doc.text(String(index + 1).padStart(2, '0'), left + 8, cursorY + 7.5, { width: 18, lineBreak: false });

        doc.font('Helvetica-Bold').fontSize(9.2).fillColor(COLORS.graphite);
        doc.text(descText, left + 28, cursorY + 6.5, { width: 194 });

        doc.font('Helvetica').fontSize(8).fillColor(COLORS.graphiteSubtle);
        doc.text(`Project: ${projectLabel}`, left + 28, cursorY + 8 + descHeight, {
          width: 194,
          ellipsis: true,
          lineBreak: false,
        });

        doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.graphiteMuted);
        doc.text(workDate, left + 226, cursorY + 7.5, { width: 62, lineBreak: false });

        doc.font('Helvetica-Bold').fontSize(8.8).fillColor(COLORS.graphite);
        doc.text(hoursStr, left + 292, cursorY + 6.5, { width: 80, align: 'right', lineBreak: false });
        doc.font('Helvetica').fontSize(7.6).fillColor(COLORS.graphiteSubtle);
        doc.text(hmsStr, left + 292, cursorY + 19, { width: 80, align: 'right', lineBreak: false });

        doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.graphiteMuted);
        doc.text(rateStr, left + 376, cursorY + 7.5, { width: 56, align: 'right', lineBreak: false });

        doc.font('Helvetica-Bold').fontSize(9.2).fillColor(COLORS.graphite);
        doc.text(amountStr, left + 436, cursorY + 7.5, { width: contentWidth - 444, align: 'right', lineBreak: false });

        doc
          .moveTo(left, cursorY + rowH)
          .lineTo(left + contentWidth, cursorY + rowH)
          .lineWidth(0.5)
          .strokeColor(COLORS.stoneBorder)
          .stroke();

        cursorY += rowH;
      });

      // Line Items Subtotal Bar
      if (cursorY + 26 > pageHeight - 60) {
        doc.addPage();
        cursorY = 44;
      }
      doc.rect(left, cursorY, contentWidth, 24).fillColor(COLORS.stone).fill();
      doc
        .moveTo(left, cursorY + 24)
        .lineTo(left + contentWidth, cursorY + 24)
        .lineWidth(0.75)
        .strokeColor(COLORS.stoneBorder)
        .stroke();

      doc.font('Helvetica-Bold').fontSize(8.8).fillColor(COLORS.graphite);
      doc.text(
        `Items Subtotal (${safeItems.length} ${safeItems.length === 1 ? 'entry' : 'entries'})`,
        left + 10,
        cursorY + 7,
        { width: 250, lineBreak: false }
      );
      doc.text(
        `${formatCompactHours(totalSeconds)} (${formatDurationHms(totalSeconds)})`,
        left + 250,
        cursorY + 7,
        { width: 126, align: 'right', lineBreak: false }
      );
      doc.text(
        formatCurrency(subtotalMinor, currency),
        left + 430,
        cursorY + 7,
        { width: contentWidth - 438, align: 'right', lineBreak: false }
      );

      cursorY += 38;

      // 6. Two-Column Payment Terms & Financial Summary
      const instrText = sanitizePdfText(
        invoice.payment_instructions,
        `Please remit payment referencing invoice ${sanitizePdfText(invoice.invoice_number)}.`
      );
      const notesText = sanitizePdfText(invoice.notes);

      const calcW = 248;
      const boxW = contentWidth - calcW - 14;
      const boxX = left + contentWidth - boxW;

      doc.font('Helvetica').fontSize(8.8);
      const instrH = doc.heightOfString(instrText, { width: calcW - 24 });
      const notesH = notesText ? doc.heightOfString(notesText, { width: calcW - 24 }) + 22 : 0;
      const amountWords = formatAmountInWords(totalAmountMinor, currency);
      doc.font('Helvetica-Bold').fontSize(8.8);
      const wordsH = doc.heightOfString(amountWords, { width: calcW - 24 });

      const termsMinH = 62 + instrH + notesH + wordsH;

      const summaryRows = [
        { label: 'Tracked Duration', value: `${formatDurationHms(totalSeconds)} (${totalSeconds.toLocaleString()}s)` },
        { label: 'Total Billable Hours', value: `${(totalSeconds / 3600).toFixed(2)} hrs` },
        { label: 'Line Items Subtotal', value: formatCurrency(subtotalMinor, currency) },
        {
          label: 'Discount Applied',
          value: discountMinor > 0 ? `-${formatCurrency(discountMinor, currency)}` : formatCurrency(0, currency),
          accent: discountMinor > 0 ? COLORS.cobalt : COLORS.graphiteMuted,
        },
        { label: 'Net Taxable Subtotal', value: formatCurrency(taxableBaseMinor, currency) },
        { label: formatTaxLabel(taxRateBps), value: formatCurrency(taxAmountMinor, currency) },
      ];
      const showPaymentRows = invoice.status !== 'VOID';
      const rightNeededH = 30 + summaryRows.length * 18 + 34 + (showPaymentRows ? 42 : 10);
      const leftCardH = Math.max(termsMinH, rightNeededH);

      const sectionHeight = Math.max(leftCardH, rightNeededH);
      if (cursorY + sectionHeight + 52 > pageHeight - 50) {
        doc.addPage();
        cursorY = 44;
      }

      const sectionTopY = cursorY;

      // Left Column Card: Payment Instructions, Client Notes & Amount in Words
      doc.roundedRect(left, sectionTopY, calcW, leftCardH, 6).fillColor(COLORS.surface).fill();
      doc.roundedRect(left, sectionTopY, calcW, leftCardH, 6).lineWidth(0.75).strokeColor(COLORS.stoneBorder).stroke();

      let ny = sectionTopY + 12;
      doc.font('Helvetica-Bold').fontSize(8.4).fillColor(COLORS.graphite);
      doc.text('PAYMENT INSTRUCTIONS', left + 12, ny, { width: calcW - 24, lineBreak: false });
      ny += 14;
      doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.graphiteMuted);
      doc.text(instrText, left + 12, ny, { width: calcW - 24 });
      ny += instrH + 12;

      if (notesText) {
        doc.font('Helvetica-Bold').fontSize(8.4).fillColor(COLORS.graphite);
        doc.text('NOTES', left + 12, ny, { width: calcW - 24, lineBreak: false });
        ny += 14;
        doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.graphiteMuted);
        doc.text(notesText, left + 12, ny, { width: calcW - 24 });
        ny += doc.heightOfString(notesText, { width: calcW - 24 }) + 12;
      }

      const wordsBandY = Math.max(ny, sectionTopY + leftCardH - wordsH - 28);
      doc
        .moveTo(left + 12, wordsBandY)
        .lineTo(left + calcW - 12, wordsBandY)
        .lineWidth(0.5)
        .strokeColor(COLORS.stoneBorder)
        .stroke();

      doc.font('Helvetica-Bold').fontSize(7.6).fillColor(COLORS.graphiteSubtle);
      doc.text('AMOUNT IN WORDS', left + 12, wordsBandY + 8, { width: calcW - 24, lineBreak: false });
      doc.font('Helvetica-Bold').fontSize(8.8).fillColor(COLORS.graphite);
      doc.text(amountWords, left + 12, wordsBandY + 20, { width: calcW - 24 });

      // Right Column: Enlarged Financial Summary Box
      doc.roundedRect(boxX, sectionTopY, boxW, rightNeededH, 6).fillColor(COLORS.surface).fill();
      doc.roundedRect(boxX, sectionTopY, boxW, rightNeededH, 6).lineWidth(0.75).strokeColor(COLORS.stoneBorder).stroke();
      doc.roundedRect(boxX, sectionTopY, boxW, 3.5, 1.5).fillColor(COLORS.cobalt).fill();

      doc.font('Helvetica-Bold').fontSize(8.8).fillColor(COLORS.graphite);
      doc.text('FINANCIAL SUMMARY', boxX + 14, sectionTopY + 12, { width: boxW - 28, lineBreak: false });

      let sy = sectionTopY + 30;
      summaryRows.forEach(row => {
        doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.graphiteMuted);
        doc.text(row.label, boxX + 14, sy, { width: 118, lineBreak: false });
        doc.font('Helvetica-Bold').fontSize(8.8).fillColor(row.accent || COLORS.graphite);
        doc.text(row.value, boxX + 116, sy, { width: boxW - 130, align: 'right', lineBreak: false });
        sy += 18;
      });

      // Highlighted Total Band
      sy += 3;
      doc.roundedRect(boxX + 9, sy, boxW - 18, 29, 4).fillColor(COLORS.cobaltTint).fill();
      doc.roundedRect(boxX + 9, sy, boxW - 18, 29, 4).lineWidth(0.7).strokeColor(COLORS.cobaltBorder).stroke();
      doc.font('Helvetica-Bold').fontSize(10.2).fillColor(COLORS.graphite);
      doc.text('Invoice Total', boxX + 16, sy + 8.5, { width: 105, lineBreak: false });
      doc.font('Helvetica-Bold').fontSize(11.8).fillColor(COLORS.cobalt);
      doc.text(formatCurrency(totalAmountMinor, currency), boxX + 106, sy + 7.5, {
        width: boxW - 122,
        align: 'right',
        lineBreak: false,
      });
      sy += 35;

      if (showPaymentRows) {
        doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.graphiteMuted);
        doc.text('Paid to Date', boxX + 14, sy, { width: 112, lineBreak: false });
        doc.font('Helvetica-Bold').fontSize(8.8).fillColor(COLORS.success);
        doc.text(formatCurrency(paidAmountMinor, currency), boxX + 114, sy, {
          width: boxW - 128,
          align: 'right',
          lineBreak: false,
        });
        sy += 17;

        doc.font('Helvetica-Bold').fontSize(9.8).fillColor(COLORS.graphite);
        doc.text('Balance Due', boxX + 14, sy, { width: 112, lineBreak: false });
        doc.fillColor(balanceDueMinor === 0 ? COLORS.success : COLORS.graphite);
        doc.text(formatCurrency(balanceDueMinor, currency), boxX + 114, sy, {
          width: boxW - 128,
          align: 'right',
          lineBreak: false,
        });
      }

      // Page footers across all generated pages (suppress auto-page-break inside bottom margin)
      const pageRange = doc.bufferedPageRange();
      for (let i = 0; i < pageRange.count; i++) {
        doc.switchToPage(i);
        const prevBottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;

        doc
          .moveTo(left, pageHeight - 44)
          .lineTo(left + contentWidth, pageHeight - 44)
          .lineWidth(0.5)
          .strokeColor(COLORS.stoneBorder)
          .stroke();

        doc.font('Helvetica').fontSize(7.8).fillColor(COLORS.graphiteSubtle);
        doc.text(
          `FreelanceFlow | ${sanitizePdfText(invoice.invoice_number)} | ${statusMeta.label} | Currency: ${currency}`,
          left,
          pageHeight - 33,
          { width: contentWidth - 90, lineBreak: false }
        );
        doc.text(`Page ${i + 1} of ${pageRange.count}`, left + contentWidth - 90, pageHeight - 33, {
          width: 90,
          align: 'right',
          lineBreak: false,
        });

        doc.page.margins.bottom = prevBottomMargin;
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function formatHmsLabel(totalSeconds) {
  return `${formatDurationHms(totalSeconds)} (${formatCompactHours(totalSeconds)})`;
}

module.exports = {
  generateInvoicePdfBuffer,
  formatCurrency,
  formatStatusMeta,
  formatTaxLabel,
  formatDurationHms,
  formatCompactHours,
  formatAmountInWords,
  aggregateProjects,
  sanitizePdfText,
};
