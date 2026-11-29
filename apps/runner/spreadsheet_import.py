"""Read a small data-only XLSX workbook in the existing isolated runner."""
import base64, io, zipfile, datetime
from openpyxl import load_workbook

def parse_workbook(encoded):
    raw=base64.b64decode(encoded,validate=True)
    if len(raw)>1024*1024: raise ValueError('XLSX zu groß')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        members=z.infolist()
        if len(members)>250 or sum(x.file_size for x in members)>12*1024*1024: raise ValueError('XLSX entpackt zu groß')
        if any(x.flag_bits&1 for x in members): raise ValueError('Verschlüsseltes XLSX')
    book=load_workbook(io.BytesIO(raw),read_only=True,data_only=False,keep_links=False)
    try:
        if len(book.worksheets)!=1: raise ValueError('Genau ein Tabellenblatt erforderlich')
        ws=book.active
        if (ws.max_row or 0)>1001 or (ws.max_column or 0)>40: raise ValueError('XLSX Zeilen-/Spaltenlimit')
        def value(cell):
            if cell.data_type=='f': raise ValueError('Formeln nicht zulässig; Werte einfügen')
            v=cell.value
            if isinstance(v,datetime.datetime): return v.date().isoformat() if v.time()==datetime.time() else v.isoformat()
            if isinstance(v,(datetime.date,datetime.time)): return v.isoformat()
            if v is None or isinstance(v,(str,bool,int,float)): return v
            raise ValueError('Zelltyp nicht unterstützt')
        rows=ws.iter_rows(max_row=ws.max_row,max_col=ws.max_column)
        header=[value(c) for c in next(rows,[])]
        if not header or any(not isinstance(h,str) or not h.strip() or h in ('__proto__','constructor','prototype') for h in header) or len(set(header))!=len(header): raise ValueError('Kopfzeile ungültig')
        result=[]
        for row in rows:
            if len(result)>=1000: raise ValueError('Zeilenlimit')
            vals=[value(c) for c in row]
            if any(v is not None for v in vals): result.append(dict(zip(header,vals)))
        return {'rows':result}
    finally: book.close()
