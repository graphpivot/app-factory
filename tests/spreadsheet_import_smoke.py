"""Local workbook parser test; no remote runner involved."""
import base64,io,sys,pathlib
from openpyxl import Workbook
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'apps/runner'))
from spreadsheet_import import parse_workbook

def encoded(workbook):
    out=io.BytesIO();workbook.save(out);return base64.b64encode(out.getvalue()).decode()
w=Workbook();w.active.append(['id','amount']);w.active.append(['K-001',12]);assert parse_workbook(encoded(w))=={'rows':[{'id':'K-001','amount':12}]}
w.active['B2']='=1+2'
try:parse_workbook(encoded(w))
except ValueError:pass
else:raise AssertionError('Formula accepted')
w.active['B2']=12;w.create_sheet('Other')
try:parse_workbook(encoded(w))
except ValueError:pass
else:raise AssertionError('Multiple sheets accepted')
print('3/3 XLSX parser expectations met')
