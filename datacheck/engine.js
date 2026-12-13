// Browser and Node share the same pure data transformations.
function verify(table){
  const [headers,...rows]=table
  if(!headers?.length||!rows.length) throw Error('empty')
  if(headers.length>100||rows.length>20000||headers.length*rows.length>300000) throw Error('limit')
  const names=headers.map(x=>String(x??'').trim())
  if(names.includes('')||new Set(names).size!==names.length) throw Error('header')
  if(rows.some(r=>r.length!==names.length)) throw Error('shape')
  return {headers:names,rows:rows.map(r=>r.map(x=>x==null?'':String(x)))}
}

function fromJSON(text){
  const rows=JSON.parse(text)
  if(!Array.isArray(rows)||!rows.length||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('json')
  const cols=new Set()
  for(const row of rows){
    for(const [k,v] of Object.entries(row)){
      if(typeof v==='object'&&v!==null)throw Error('json')
      cols.add(k)
    }
  }
  if(cols.size>100||cols.size*rows.length>300000)throw Error('limit')
  const headers=[...cols]
  return verify([headers,...rows.map(row=>headers.map(k=>Object.hasOwn(row,k)?row[k]:''))])
}

function fromCSV(text){
  const data=[]
  let row=[],cell='',inside=false,closed=false
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n'
  const first=text.split('\n',1)[0].replace(/"[^"]*"/g,'')
  const sep=[',',';','\t'].sort((a,b)=>first.split(b).length-first.split(a).length)[0]
  for(let i=0;i<text.length;i++){
    const ch=text[i]
    if(inside){
      if(ch!=='"')cell+=ch
      else if(text[i+1]==='"'){cell+='"';i++}
      else{inside=false;closed=true}
    }else if(ch===sep||ch==='\n'){
      row.push(cell);cell='';closed=false
      if(row.length>100)throw Error('limit')
      if(ch==='\n'){
        if(row.length>1||row[0].trim())data.push(row)
        row=[]
      }
    }else if(ch==='"'&&!cell&&!closed)inside=true
    else if(closed||ch==='"')throw Error('shape')
    else cell+=ch
  }
  if(inside)throw Error('shape')
  return verify(data)
}

function numeric(v){
  return /^[-+]?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(v)&&Number.isFinite(+v)&&Math.abs(+v)<=Number.MAX_SAFE_INTEGER
}
function quantile(sorted,q){
  const pos=(sorted.length-1)*q,i=Math.floor(pos)
  return sorted[i]+(pos-i)*((sorted[i+1]??sorted[i])-sorted[i])
}
function profile(data){
  const {headers,rows}=data
  const flags=rows.map(()=>({blank:[],outlier:[],duplicate:false})),seen=new Set()
  let missing=0,duplicates=0,outliers=0
  rows.forEach((row,i)=>{
    const key=JSON.stringify(row.map(x=>x.trim()))
    if(seen.has(key)){flags[i].duplicate=true;duplicates++}
    seen.add(key)
  })
  const columns=headers.map((name,j)=>{
    const cells=rows.map(r=>r[j].trim()), values=cells.filter(Boolean)
    cells.forEach((v,i)=>{if(!v){missing++;flags[i].blank.push(j)}})
    const freq=new Map()
    for(const v of values)freq.set(v,(freq.get(v)||0)+1)
    const top=[...freq].sort((a,b)=>b[1]-a[1]).slice(0,6)
    const c={name,missing:cells.length-values.length,unique:freq.size,top,outliers:0,type:'text'}
    if(!values.length)c.type='empty'
    else if(values.every(numeric)){
      c.type='number'
      const nums=values.map(Number).sort((a,b)=>a-b)
      const q1=quantile(nums,.25),q3=quantile(nums,.75),span=(q3-q1)*1.5
      Object.assign(c,{min:nums[0],max:nums.at(-1),mean:nums.reduce((a,b)=>a+b,0)/nums.length,median:quantile(nums,.5)})
      if(nums.length>=4){
        c.bounds=[q1-span,q3+span]
        cells.forEach((x,i)=>{
          if(x&&(+x<c.bounds[0]||+x>c.bounds[1])){flags[i].outlier.push(j);outliers++;c.outliers++}
        })
      }
    }else if(values.every(x=>/^(true|false)$/i.test(x)))c.type='boolean'
    else if(values.every(x=>/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x))c.type='date'
    return c
  })
  const total=rows.length
  const score=Math.round(100*(1-.6*missing/(total*headers.length)-.4*duplicates/total))
  return {total,columns,flags,score,missing,duplicates,outliers}
}

function transform(data,opts){
  const seen=new Set(),rows=[]
  const cols=profile(data).columns
  for(const source of data.rows){
    const row=source.map((x,j)=>{
      if(x.trim())return opts.trim?x.trim():x
      if(opts.mode==='fill')return opts.value
      if(opts.mode==='median'&&cols[j].type==='number')return String(cols[j].median)
      return x
    })
    if(opts.mode==='drop'&&row.some(x=>!x.trim()))continue
    const k=JSON.stringify(row.map(x=>x.trim()))
    if(opts.dedup&&seen.has(k))continue
    seen.add(k);rows.push(row)
  }
  if(!rows.length)throw Error('all')
  return {headers:data.headers,rows}
}

function exportCSV({headers,rows}){
  const quote=x=>{
    if(/^[\s]*[=+@-]/.test(x)&&!numeric(x.trim()))x="'"+x
    return '"'+x.replaceAll('"','""')+'"'
  }
  return '\uFEFF'+[headers,...rows].map(row=>row.map(quote).join(',')).join('\r\n')
}
if(typeof module!=='undefined')module.exports={fromCSV,fromJSON,profile,transform,exportCSV}
