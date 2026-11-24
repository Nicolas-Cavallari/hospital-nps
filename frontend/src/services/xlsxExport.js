const encoder = new TextEncoder();

function escapeXml(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function columnName(index) {
  let value = index + 1;
  let name = '';
  while (value > 0) { const remainder = (value - 1) % 26; name = String.fromCharCode(65 + remainder) + name; value = Math.floor((value - 1) / 26); }
  return name;
}

function sheetXml(rows) {
  const sheetRows = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, columnIndex) => {
    const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
    if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${reference}"><v>${value}</v></c>`;
    return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`;
}

let crcTable;
function crc32(bytes) {
  if (!crcTable) crcTable = Array.from({ length: 256 }, (_, index) => { let value = index; for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1; return value >>> 0; });
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function write16(target, value) { target.push(value & 0xff, (value >>> 8) & 0xff); }
function write32(target, value) { write16(target, value & 0xffff); write16(target, (value >>> 16) & 0xffff); }
function append(target, bytes) { for (const byte of bytes) target.push(byte); }

function zipStore(files) {
  const output = [];
  const central = [];
  let offset = 0;
  const date = 0x21; // DOS date 1980-01-01
  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(content);
    const crc = crc32(data);
    const local = [];
    write32(local, 0x04034b50); write16(local, 20); write16(local, 0x0800); write16(local, 0); write16(local, 0); write16(local, date);
    write32(local, crc); write32(local, data.length); write32(local, data.length); write16(local, name.length); write16(local, 0);
    append(local, name); append(local, data); append(output, local);

    const entry = [];
    write32(entry, 0x02014b50); write16(entry, 20); write16(entry, 20); write16(entry, 0x0800); write16(entry, 0); write16(entry, 0); write16(entry, date);
    write32(entry, crc); write32(entry, data.length); write32(entry, data.length); write16(entry, name.length); write16(entry, 0); write16(entry, 0);
    write16(entry, 0); write16(entry, 0); write32(entry, 0); write32(entry, offset); append(entry, name); append(central, entry);
    offset += local.length;
  }
  const centralOffset = output.length;
  append(output, central);
  const end = [];
  write32(end, 0x06054b50); write16(end, 0); write16(end, 0); write16(end, Object.keys(files).length); write16(end, Object.keys(files).length);
  write32(end, central.length); write32(end, centralOffset); write16(end, 0); append(output, end);
  return new Uint8Array(output);
}

export function downloadXlsx(filename, sheetName, rows) {
  const workbookFiles = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': sheetXml(rows),
  };
  const blob = new Blob([zipStore(workbookFiles)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  URL.revokeObjectURL(url);
}
