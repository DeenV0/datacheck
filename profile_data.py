"""Profile local CSV, TSV, flat JSON or XLSX files without sending any data."""
import argparse
import csv
import json
import math
import re
import statistics
from datetime import date, datetime
from pathlib import Path


def text(value):
    if value is None:
        return ''
    if isinstance(value, bool):
        return str(value).lower()
    if isinstance(value, datetime) and value.time()==datetime.min.time():
        return value.date().isoformat()
    return str(value)


def load(path):
    ext = path.suffix.lower()
    if ext == '.xlsx':
        from openpyxl import load_workbook
        book = load_workbook(path, read_only=True, data_only=True)
        try:
            records = [list(map(text,row)) for row in book.worksheets[0].values if any(x is not None for x in row)]
        finally:
            book.close()
    elif ext == '.json':
        items = json.loads(path.read_text(encoding='utf-8-sig'))
        if not isinstance(items,list) or not items or any(not isinstance(item,dict) or
                any(isinstance(v,(dict,list)) for v in item.values()) for item in items):
            raise ValueError('Expected an array of flat objects')
        keys = list(dict.fromkeys(k for item in items for k in item))
        records = [keys]+[[text(item.get(k)) for k in keys] for item in items]
    elif ext in ('.csv','.tsv'):
        with path.open(encoding='utf-8-sig',newline='') as f:
            try:
                dialect = csv.Sniffer().sniff(f.readline(),delimiters=',;\t')
            except csv.Error:
                dialect = csv.excel
            f.seek(0)
            records = [row for row in csv.reader(f,dialect=dialect,strict=True) if row]
    else:
        raise ValueError('Use .csv, .tsv, .json or .xlsx')
    if len(records)<2:
        raise ValueError('Expected header and data')
    names = [s.strip() for s in records[0]]
    if not names or not all(names) or len(names)!=len(set(names)) or any(len(r)!=len(names) for r in records):
        raise ValueError('Missing/duplicate header or inconsistent row length')
    return names,records[1:]


def describe(values):
    valid = [s.strip() for s in values if s.strip()]
    col = dict(missing=len(values)-len(valid),unique=len(set(valid)),outliers=0,type='text')
    if not valid:
        col['type']='empty'
    elif all(re.fullmatch(r'[-+]?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:e[+-]?[0-9]+)?',v,re.I)
             and abs(float(v))<=2**53-1 for v in valid):
        nums=list(map(float,valid))
        col.update(type='number',min=min(nums),max=max(nums),mean=statistics.fmean(nums),median=statistics.median(nums))
        if len(nums)>=4:
            q1,_,q3=statistics.quantiles(nums,method='inclusive')
            distance=1.5*(q3-q1)
            col['outliers']=sum(v<q1-distance or v>q3+distance for v in nums)
    elif all(v.lower() in ('true','false') for v in valid):
        col['type']='boolean'
    elif all(re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}',v) for v in valid):
        try:
            for v in valid:
                date.fromisoformat(v)
            col['type']='date'
        except ValueError:
            pass
    return col


def profile(names,rows):
    columns={k:describe(v) for k,v in zip(names,zip(*rows))}
    missing=sum(c['missing'] for c in columns.values())
    dup=len(rows)-len({tuple(v.strip() for v in row) for row in rows})
    score=math.floor(100*(1-.6*missing/(len(rows)*len(names))-.4*dup/len(rows))+.5)
    return dict(rows=len(rows),duplicates=dup,missing=missing,score=score,columns=columns)


def clean(rows,mode):
    columns=[describe(v) for v in zip(*rows)]
    seen=set()
    for row in rows:
        row=[v.strip() for v in row]
        if mode=='drop' and '' in row:
            continue
        if mode=='median':
            row=[v or (str(c['median']).removesuffix('.0') if 'median' in c else '') for v,c in zip(row,columns)]
        key=tuple(row)
        if key not in seen:
            seen.add(key)
            yield row


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',type=Path)
    parser.add_argument('--clean',type=Path,help='Write a new cleaned JSON file')
    parser.add_argument('--missing',choices=['keep','drop','median'],default='keep')
    args=parser.parse_args()
    try:
        names,rows=load(args.file)
        report={'original':profile(names,rows)}
        if args.clean:
            if args.clean.suffix.lower()!='.json':
                raise ValueError('Clean output must end in .json')
            cleaned=list(clean(rows,args.missing))
            if not cleaned:
                raise ValueError('Nothing left after cleaning')
            report['cleaned']=profile(names,cleaned)
            with args.clean.open('x',encoding='utf8') as f:
                json.dump([dict(zip(names,r)) for r in cleaned],f,ensure_ascii=False,indent=2)
        print(json.dumps(report,ensure_ascii=False,indent=2))
    except (OSError,ValueError,ImportError,csv.Error) as exc:
        parser.error(str(exc))
