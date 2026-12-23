// PDF sintético mínimo con texto extraíble (sin datos reales)
require('./qa5-guard.cjs').local() // solo bucle local (ver qa5-guard.cjs)
module.exports = (lines) => {
  const objs = []; const content = 'BT /F1 11 Tf 50 780 Td 14 TL ' + lines.map((l) => '(' + l.replace(/[()\\]/g, '') + ') Tj T*').join(' ') + ' ET'
  objs.push('<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  let out = '%PDF-1.4\n'; const off = []; objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` }); const x = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`
  return Buffer.from(out, 'latin1')
}
