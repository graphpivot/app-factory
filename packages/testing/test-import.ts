import { sha256 } from '../factory/build.ts';
import { record, identifier } from '../factory/validate.ts';
/** CSV parser for bounded, UTF-8 RFC 4180 style files; no spreadsheet formulas executed. */
export class CsvRows {
    parse(content:string):Record<string,string>[] {
        const rows:string[][]=[];let row:string[]=[],field='',quoted=false,closed=false;
        const push=()=>{row.push(field);field='';closed=false;};
        const line=()=>{push();rows.push(row);row=[];};
        for(let i=0;i<content.length;i++){
            const ch=content[i];
            if(quoted){if(ch==='"'){if(content[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=ch;continue;}
            if(ch===','){push();continue;}
            if(ch==='\r'||ch==='\n'){if(ch==='\r'&&content[i+1]==='\n')i++;line();continue;}
            if(ch==='"'&&!field&&!closed){quoted=true;continue;}
            if(closed||ch==='"')throw Error('CSV-Anführungszeichen ungültig');
            field+=ch;
        }
        if(quoted)throw Error('CSV-Zelle nicht geschlossen');
        if(field||row.length||closed)line();
        const header=rows.shift();if(!header?.length||new Set(header).size!==header.length||header.some(h=>!h.trim()||['__proto__','constructor','prototype'].includes(h)))throw Error('CSV-Kopfzeile ungültig');
        if(rows.length>1000||rows.some(r=>r.length!==header.length))throw Error('CSV-Spaltenzahl oder Zeilenlimit');
        return rows.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]])));
    }
}
export class TestImport {
    async parse(raw:unknown):Promise<{name:string;base64:string;hash:string;patch:unknown}> {
        const o=record(raw),name=String(o.name??''),base64=o.base64;
        if(!/^[^/\\\x00-\x1f]{1,120}\.(json|csv|xlsx)$/i.test(name)||typeof base64!=='string'||base64.length>1400000)throw Error('JSON/CSV/XLSX bis 1 MiB erforderlich');
        const bytes=Buffer.from(base64,'base64');if(bytes.length>1024*1024||bytes.toString('base64')!==base64)throw Error('Ungültige Dateikodierung');
        const hash=sha256(bytes), spreadsheet=name.toLowerCase().endsWith('.xlsx'),csv=name.toLowerCase().endsWith('.csv');
        const content=spreadsheet?'':new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'');
        const value=spreadsheet?await this.xlsx(base64):csv?new CsvRows().parse(content):JSON.parse(content);
        if(o.kind==='cases'){
            if(!Array.isArray(value)||!value.length)throw Error('Testfalldatei benötigt Array');
            const cases=(csv||spreadsheet)?value.map((rawRow:unknown)=>{const r=record(rawRow);return {id:r.id,title:r.title,category:r.category,viewport:r.viewport,requirements:JSON.parse(String(r.requirements)),steps:JSON.parse(String(r.steps))};}):value;
            return {name,base64,hash,patch:{upsertCases:cases}};
        }
        if(o.kind!=='dataset')throw Error('Importart ungültig');
        const schema=record(o.schema); identifier(schema.id);
        if(!Array.isArray(value))throw Error('Daten benötigen Zeilenarray');
        const fields=Array.isArray(schema.fields)?schema.fields.map(record):[];
        const rows=csv?value.map((rawRow:unknown)=>Object.fromEntries(Object.entries(record(rawRow)).map(([key,v])=>[key,this.cell(v,fields.find(f=>f.name===key)?.type)]))):value;
        return {name,base64,hash,patch:{upsertDatasets:[{...schema,count:rows.length,rows}]}};
    }
    private async xlsx(base64:string):Promise<unknown> {
        const url=process.env.RUNNER_URL, token=process.env.RUNNER_TOKEN;
        if(!url||!token||new URL(url).protocol!=='https:')throw Error('Isolierten HTTPS-Runner für XLSX-Import konfigurieren.');
        const response=await fetch(url.replace(/\/$/,'')+'/jobs',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({kind:'import-xlsx',base64}),signal:AbortSignal.timeout(60000),redirect:'error'});
        if(!response.ok)throw Error('XLSX konnte nicht im isolierten Runner gelesen werden. Nur ein Blatt, Werte ohne Formeln.');
        const value=record(await response.json());if(!Array.isArray(value.rows)||value.rows.length>1000)throw Error('XLSX-Ergebnis ungültig');return value.rows;
    }
    private cell(value:unknown,type:unknown):unknown {
        if(typeof value!=='string')return value;
        if(type==='integer'||type==='number'){if(value.trim()&&Number.isFinite(Number(value)))return Number(value);}
        if(type==='boolean'){if(value==='true')return true;if(value==='false')return false;}
        return value;
    }
}
