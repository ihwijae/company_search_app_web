import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { MAJOR_MATERIAL_GROUPS, MAJOR_MATERIAL_PLAN_TITLE, normalizeMajorMaterialItems } from '../majorMaterials.js';

const A4 = [595.28, 841.89];
const BLACK = rgb(0, 0, 0);
const GRID = rgb(.55, .55, .55);
const SHADE = rgb(.955, .955, .955);
const FRAME = { left: 60, right: 541, top: 743, bottom: 68 };
const COLUMN_WIDTHS = [39, 58, 100, 177, 64, 38];
const COLUMNS = COLUMN_WIDTHS.reduce((edges, width) => [...edges, edges.at(-1) + width], [63]);
const TABLE_HEADER_HEIGHT = 56;
const TABLE_BOTTOM = FRAME.bottom + 12;
const SUPPLIER_NUMBERS = ['①', '②', '③', '④'];

function wrap(value, font, size, width) {
  const lines = [];
  for (const paragraph of String(value || '').trim().split(/\r?\n/u)) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/u)) {
      const candidate = [line, word].filter(Boolean).join(' ');
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const character of word) {
        if (line && font.widthOfTextAtSize(line + character, size) > width) {
          lines.push(line);
          line = '';
        }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

function drawText(page, value, x, y, size, font) {
  if (value) page.drawText(value, { x, y, size, font, color: BLACK });
}

function centered(page, value, left, width, y, size, font) {
  drawText(page, value, left + (width - font.widthOfTextAtSize(value, size)) / 2, y, size, font);
}

function rule(page, x1, y1, x2, y2, thickness = .45) {
  page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, color: GRID });
}

function addPage(pdf, fonts) {
  const page = pdf.addPage(A4);
  page.drawRectangle({
    x: FRAME.left, y: FRAME.bottom, width: FRAME.right - FRAME.left, height: FRAME.top - FRAME.bottom,
    borderColor: GRID, borderWidth: .55,
  });
  const title = MAJOR_MATERIAL_PLAN_TITLE;
  const size = 15;
  const width = fonts.bold.widthOfTextAtSize(title, size);
  const left = (A4[0] - width) / 2;
  drawText(page, title, left, 716, size, fonts.bold);
  rule(page, left, 713, left + width, 713, .7);
  return page;
}

function drawProjectHeading(page, noticeTitle, companies, bold) {
  let baseline = 686;
  for (const [label, value] of [['계 약 명 :', noticeTitle], ['시 공 사 :', companies]]) {
    drawText(page, `▪ ${label}`, 69, baseline, 11.5, bold);
    for (const line of wrap(value, bold, 11.5, 390)) {
      drawText(page, line, 147, baseline, 11.5, bold);
      baseline -= 16;
    }
    baseline -= 7;
  }
  drawText(page, '▪ 선정업체', 69, baseline, 11.5, bold);
  return baseline - 9;
}

function cellLines(page, lines, column, top, height, { font, size, align = 'left' }) {
  const lineHeight = size * 1.22;
  const baseline = top - (height - (lines.length - 1) * lineHeight) / 2 - size * .32;
  lines.forEach((line, index) => {
    const y = baseline - index * lineHeight;
    if (align === 'center') centered(page, line, COLUMNS[column], COLUMN_WIDTHS[column], y, size, font);
    else drawText(page, line, COLUMNS[column] + 4, y, size, font);
  });
}

function supplierRow(supplier, index, font) {
  if (!supplier) return { names: [], addresses: [], size: 10.5, height: 32 };
  const name = `${SUPPLIER_NUMBERS[index]}${supplier.companyName}`;
  const qualityMark = supplier.companyName.trim() ? '○' : '';
  for (const size of [10.5, 9, 8]) {
    const names = wrap(name, font, size, COLUMN_WIDTHS[2] - 8);
    const addresses = wrap(supplier.address, font, size, COLUMN_WIDTHS[3] - 8);
    const height = Math.max(32, Math.max(names.length, addresses.length) * size * 1.22 + 7);
    if (height <= 485) return { names, addresses, qualityMark, size, height };
  }
  throw new Error('주요자재 업체명 또는 주소가 한 페이지에 들어가지 않습니다. 입력 내용을 확인해 주세요.');
}

function drawTable(page, groups, top, { bold, regular }) {
  const left = COLUMNS[0];
  const right = COLUMNS.at(-1);
  const bodyTop = top - TABLE_HEADER_HEIGHT;
  const bottom = bodyTop - groups.flatMap(({ rows }) => rows).reduce((total, row) => total + row.height, 0);
  page.drawRectangle({ x: left, y: bodyTop, width: right - left, height: TABLE_HEADER_HEIGHT, color: SHADE });
  page.drawRectangle({ x: left, y: bottom, width: COLUMN_WIDTHS[0], height: bodyTop - bottom, color: SHADE });
  for (const x of COLUMNS.slice(1, -1)) rule(page, x, top, x, bottom);
  rule(page, left, top, right, top, .65);
  rule(page, left, bodyTop, right, bodyTop);
  rule(page, left, bottom, right, bottom, .65);

  ['공종', '자재명', '선정업체', '소재지', '품질기준\n충족여부\n(자가진단)', '비고'].forEach((label, column) => {
    cellLines(page, label.split('\n'), column, top, TABLE_HEADER_HEIGHT, { font: bold, size: 10.5, align: 'center' });
  });
  cellLines(page, ['전기'], 0, bodyTop, bodyTop - bottom, { font: bold, size: 10.5, align: 'center' });

  let y = bodyTop;
  for (const [groupIndex, { label, rows }] of groups.entries()) {
    const groupHeight = rows.reduce((total, row) => total + row.height, 0);
    if (groupIndex) rule(page, COLUMNS[1], y, right, y);
    cellLines(page, [`▪ ${label}`], 1, y, groupHeight, { font: regular, size: 10 });
    for (const [rowIndex, row] of rows.entries()) {
      if (rowIndex) rule(page, COLUMNS[2], y, COLUMNS[5], y);
      cellLines(page, row.names, 2, y, row.height, { font: regular, size: row.size });
      cellLines(page, row.addresses, 3, y, row.height, { font: regular, size: row.size });
      if (row.qualityMark) {
        cellLines(page, [row.qualityMark], 4, y, row.height, { font: regular, size: 10.5, align: 'center' });
      }
      y -= row.height;
    }
  }
  return bottom;
}

function drawPledge(pdf, page, tableBottom, { noticeTitle, companyNames, companies, writtenDate }, fonts) {
  const { regular, bold } = fonts;
  const paragraph = `${noticeTitle} 입찰(적격심사)에 참여하는 ${companyNames}는 당해지구 「주요 마감자재 선정계획서」상의 자재 선정업체를 공사의 책임있는 사유 또는 부도·파산, 자재품귀, 수급·생산불능, 품질기준 미충족 등 기타 천재지변에 준하는 등의 불가항력의 경우를 제외하고, 반드시 사용할 것을 확약합니다.`;
  const lines = wrap(paragraph, regular, 10, 456);
  const signatures = companies.map(({ name, representative }) => ({
    company: wrap(`시공사 : ${name || '(미입력)'}`, bold, 9.5, 146),
    representative: wrap(`대표 ${representative || '(미입력)'}  (인)`, bold, 9.5, 132),
  }));
  const signatureRows = [];
  for (let index = 0; index < signatures.length; index += 3) signatureRows.push(signatures.slice(index, index + 3));
  const signatureHeight = (row) => Math.max(...row.map(({ company, representative }) => (
    (company.length + representative.length) * 13 + 2
  )));

  let headingY = tableBottom - 32;
  const paragraphHeight = 60 + lines.length * 16;
  const signaturesHeight = signatureRows.reduce((total, row) => total + signatureHeight(row), 0);
  if (headingY - paragraphHeight - signaturesHeight < TABLE_BOTTOM && tableBottom < 680) {
    page = addPage(pdf, fonts);
    headingY = 680;
  }

  drawText(page, '▪ 선정업체 사용 확약서', 69, headingY, 11.5, bold);
  let y = headingY - 35;
  for (const line of lines) {
    if (y < TABLE_BOTTOM) {
      page = addPage(pdf, fonts);
      y = 680;
    }
    drawText(page, line, 73, y, 10, regular);
    y -= 16;
  }
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(writtenDate || '');
  const date = dateParts ? `${dateParts[1]} 년 ${Number(dateParts[2])} 월 ${Number(dateParts[3])} 일` : '(작성날짜 미입력)';
  if (y - 44 < TABLE_BOTTOM) {
    page = addPage(pdf, fonts);
    y = 680;
  }
  centered(page, date, 0, A4[0], y - 22, 12, bold);
  y -= 66;
  for (const row of signatureRows) {
    const height = signatureHeight(row);
    if (y - height < TABLE_BOTTOM) {
      page = addPage(pdf, fonts);
      y = 680;
    }
    row.forEach(({ company, representative }, index) => {
      const x = 73 + index * 156;
      company.forEach((line, lineIndex) => drawText(page, line, x, y - lineIndex * 13, 9.5, bold));
      representative.forEach((line, lineIndex) => drawText(page, line, x + 14, y - company.length * 13 - 13 - lineIndex * 13, 9.5, bold));
    });
    y -= height + 12;
  }
}

export async function createLhMajorMaterialsPdf(inputs, items, { regularFontBytes, boldFontBytes, subsetFonts = true }) {
  const settings = normalizeMajorMaterialItems(items);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(regularFontBytes, { subset: subsetFonts });
  const bold = await pdf.embedFont(boldFontBytes || regularFontBytes, { subset: subsetFonts });
  const fonts = { regular, bold };
  const noticeTitle = inputs.noticeTitle?.trim() || '(공사명 미입력)';
  const companies = inputs.companies;
  const companyNames = companies.map(({ name }) => name || '(업체명 미입력)').join(', ');
  const groups = MAJOR_MATERIAL_GROUPS.map(({ id, label }) => ({
    label,
    rows: settings[id].length ? settings[id].map((supplier, index) => supplierRow(supplier, index, regular))
      : [supplierRow(null, 0, regular)],
  }));

  let page = addPage(pdf, fonts);
  let top = drawProjectHeading(page, noticeTitle, companyNames, bold);
  let pageGroups = [];
  let remaining = top - TABLE_HEADER_HEIGHT - TABLE_BOTTOM;
  for (const { label, rows } of groups) {
    let pageGroup;
    for (const row of rows) {
      if (row.height > remaining) {
        if (pageGroups.length) drawTable(page, pageGroups, top, fonts);
        page = addPage(pdf, fonts);
        top = 681;
        drawText(page, '▪ 선정업체 (계속)', 69, top + 9, 11.5, bold);
        remaining = top - TABLE_HEADER_HEIGHT - TABLE_BOTTOM;
        pageGroups = [];
        pageGroup = null;
      }
      if (!pageGroup) {
        pageGroup = { label, rows: [] };
        pageGroups.push(pageGroup);
      }
      pageGroup.rows.push(row);
      remaining -= row.height;
    }
  }
  const tableBottom = drawTable(page, pageGroups, top, fonts);
  drawPledge(pdf, page, tableBottom, { noticeTitle, companyNames, companies, writtenDate: inputs.writtenDate }, fonts);
  pdf.setTitle(`${MAJOR_MATERIAL_PLAN_TITLE} - ${noticeTitle}`);
  pdf.setAuthor('협정보조');
  return { bytes: await pdf.save(), pageCount: pdf.getPageCount() };
}
