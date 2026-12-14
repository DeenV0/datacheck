const $=s=>document.querySelector(s)
let vi=(new URLSearchParams(location.search).get('lang')||document.documentElement.lang)==='vi'
const t=(en,v)=>vi?v:en
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=n=>typeof n==='number'?n.toLocaleString(vi?'vi-VN':'en-US',{maximumFractionDigits:3}):'–'
const dataTypes=()=>({number:t('Number','Số'),date:t('Date','Ngày'),text:t('Text','Văn bản'),boolean:'Boolean',empty:t('Empty','Trống')})
const sample=fromCSV(`ticket,team,minutes,rating,opened
T001,Network,16,5,2026-11-01
T002,Windows,21,4,2026-11-02
T003,Hardware,18,,2026-11-03
T004,Network,27,4,2026-11-04
T005,Windows,19,5,2026-11-05
T006,Hardware,22,3,2026-11-06
T007,Network,24,4,2026-11-07
T008,,185,5,2026-11-08
T009,Network,23,4,2026-11-09
T010,Windows,,4,2026-11-10
T005,Windows,19,5,2026-11-05
T011,Hardware,12,3,2026-11-11
T012,Network,20,4,2026-11-12
T013,Windows,15,4,2026-11-13
T014,Hardware,26,5,2026-11-14
T003,Hardware,18,,2026-11-03`)
let source=sample,data=source,report=profile(data),fileName='',tab=0,col=2,page=0,filter='',search='',request=0
let opts={trim:true,dedup:true,mode:'keep',value:''}
const name=()=>fileName||t('Support tickets · sample','Ticket hỗ trợ · mẫu')
const meter=p=>`<div class="meter"><span style="width:${p}%"></span></div>`
const bars=(label,n,max)=>`<div class="bars"><b title="${esc(label)}">${esc(label)}</b>${meter(100*n/Math.max(max,1))}${fmt(n)}</div>`
const formula=()=>t('Quality = 60% complete cells + 40% non-duplicate rows. Outliers are flagged separately.','Điểm = 60% tỷ lệ ô có dữ liệu + 40% tỷ lệ dòng không trùng. Ngoại lệ được báo riêng.')
function message(code){
 const error={
  header:['Use unique, nonempty column names.','Tên cột phải khác nhau và không trống.'],
  empty:['Include a header and at least one row.','Cần tiêu đề và ít nhất một dòng.'],
  shape:['Check quotes and number of columns.','Kiểm tra dấu nháy và số cột.'],
  limit:['Limit: 5 MB, 20,000 rows, 100 columns, 300,000 cells or 16 MB of Excel XML.','Giới hạn 5 MB, 20.000 dòng, 100 cột, 300.000 ô hoặc 16 MB XML trong Excel.'],
  json:['Use a JSON array of flat objects.','Cần một mảng JSON gồm các đối tượng không lồng nhau.'],
  all:['This would remove all records. Change the rules.','Thao tác này xóa hết dữ liệu. Hãy đổi quy tắc.'],
  formula:['Save Excel formulas as values first.','Hãy chuyển công thức Excel thành giá trị trước.'],
  fill:['Enter a replacement value.','Nhập giá trị thay thế.'],
  xlsx:['Cannot read this workbook. Try a simple XLSX or CSV.','Không đọc được bảng tính. Hãy thử XLSX đơn giản hoặc CSV.']
 }
 return t(...(error[code]||['Choose a valid UTF-8 CSV, TSV, JSON or XLSX file.','Chọn tệp CSV, TSV, JSON UTF-8 hoặc XLSX hợp lệ.']))
}
function reset(d,n){
 rules=[]
 lastRows=null;source=data=d;fileName=n;report=profile(d);tab=page=0;filter=search=''
 col=Math.max(0,report.columns.findIndex(c=>c.type==='number'))
 opts={trim:true,dedup:true,mode:'keep',value:''}
 $('#alert').textContent='';render()
}
async function loadFile(file){
 if(!file)return
 const token=++request
 $('#alert').textContent=t('Reading…','Đang đọc…')
 const ext=file.name.split('.').pop().toLowerCase()
 try{
  if(file.size>5000000)throw Error('limit')
  const buffer=await file.arrayBuffer()
  let d
  if(ext==='xlsx')d=await fromXLSX(buffer)
  else{
    const text=new TextDecoder('utf-8',{fatal:true}).decode(buffer)
    if(ext==='json')d=fromJSON(text)
    else if(['csv','tsv'].includes(ext))d=fromCSV(text)
    else throw Error('format')
  }
  if(token===request)reset(d,file.name)
 }catch(e){
  if(token===request)$('#alert').textContent=message(ext==='xlsx'&&!['limit','header','empty','formula'].includes(e.message)?'xlsx':e.message)+' '+t('Current data unchanged.','Dữ liệu hiện tại vẫn được giữ nguyên.')
 }
}
function metrics(r){
 const items=[[t('Quality score','Điểm chất lượng'),r.score+'/100'],[t('Missing cells','Ô trống'),fmt(r.missing)],[t('Duplicate rows','Dòng trùng'),fmt(r.duplicates)],[t('Outlier cells','Ô bất thường'),fmt(r.outliers)]]
 return '<div class="metrics">'+items.map(([k,v])=>`<section class="metric"><p>${k}</p><strong>${v}</strong></section>`).join('')+'</div>'
}
function table(head,body){
 return '<div class="scroll" tabindex="0" role="region" aria-label="'+t('Scrollable table','Bảng có thể cuộn')+'"><table><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function summary(print=false){
 return table([t('Column','Cột'),t('Type','Kiểu'),t('Distinct','Giá trị riêng'),t('Missing','Trống'),t('Outliers','Ngoại lệ'),'Min',t('Mean','Trung bình'),t('Median','Trung vị'),'Max'],report.columns.map((c,i)=>[
  print?esc(c.name):`<button data-col="${i}">${esc(c.name)}</button>`,dataTypes()[c.type],c.unique,c.missing,c.outliers,...[c.min,c.mean,c.median,c.max].map(fmt)
 ]))
}
function overview(){
 const columns=report.columns
 $('#content').innerHTML=`<div class="duo"><div class="box"><h2>${t('Missing values','Dữ liệu thiếu')}</h2><p>${t('Up to six columns, scaled by row count','Tối đa sáu cột, theo tổng số dòng')}</p>
 ${[...columns].sort((a,b)=>b.missing-a.missing).slice(0,6).map(c=>bars(c.name,c.missing,report.total)).join('')}</div>
 <div class="box" id="detail"></div></div>
 <div class="box"><h2>${t('Column profiles','Thống kê từng cột')}</h2><p>${t('Select a column to inspect its distribution.','Chọn cột để xem phân bố.')}</p>${summary()}</div>`
 document.querySelectorAll('[data-col]').forEach(b=>b.onclick=()=>{col=+b.dataset.col;distribution();$('#detail').scrollIntoView({block:'nearest'})})
 distribution()
}
function distribution(){
 const c=report.columns[col]
 let body=''
 if(c.type==='number'&&c.min!==c.max){
  const step=(c.max-c.min)/6
  const bins=Array(6).fill(0)
  for(const row of data.rows)if(row[col].trim())bins[Math.min(5,Math.floor((+row[col]-c.min)/step))]++
  body=bins.map((n,i)=>bars(fmt(c.min+step*i)+' – '+fmt(c.min+step*(i+1)),n,Math.max(...bins))).join('')
  if(c.bounds)body+='<p>IQR · '+t('Expected range','Khoảng tham chiếu')+' '+c.bounds.map(fmt).join(' – ')+'</p>'
 }else body=c.top.map(([k,v])=>bars(k,v,c.top[0][1])).join('')||'—'
 $('#detail').innerHTML=`<div class="row"><h2>${t('Distribution','Phân bố')}</h2><select id="feature" aria-label="Column">${report.columns.map((x,i)=>`<option value="${i}" ${i===col?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>${body}`
 $('#feature').onchange=e=>{col=+e.target.value;distribution()}
}
function records(){
 $('#content').innerHTML=`<div class="box"><div class="row"><input id="search" placeholder="${t('Search rows','Tìm trong bảng')}" aria-label="Search" value="${esc(search)}"><select id="filter" aria-label="Filter">${['','blank','duplicate','outlier'].map((k,i)=>`<option value="${k}" ${filter===k?'selected':''}>${(vi?['Tất cả','Thiếu dữ liệu','Trùng lặp','Ngoại lệ']:['All rows','Missing','Duplicates','Outliers'])[i]}</option>`).join('')}</select></div><div id="rows"></div></div>`
 $('#search').oninput=e=>{search=e.target.value;page=0;showRows()}
 $('#filter').onchange=e=>{filter=e.target.value;page=0;showRows()};showRows()
}
let lastRows
function showRows(){
 const hits=[]
 const q=search.trim().toLowerCase()
 if(lastRows?.data===data&&lastRows.q===q&&lastRows.filter===filter)return renderHits(lastRows.hits)
 data.rows.forEach((row,i)=>{
  const f=report.flags[i]
  if(filter&&!(filter==='duplicate'?f.duplicate:f[filter].length))return
  if(!q||row.some(v=>v.toLowerCase().includes(q)))hits.push(i)
 })
 lastRows={data,q,filter,hits}
 renderHits(hits)
}
function renderHits(hits){
 const cells=hits.slice(page*20,page*20+20).map(i=>{
  const f=report.flags[i]
  return [i+1,f.duplicate?t('Duplicate','Trùng'):'',...data.rows[i].map((x,j)=>!x.trim()?'<mark class="bad">∅</mark>':f.outlier.includes(j)?'<mark class="warn">'+esc(x)+'</mark>':esc(x))]
 })
 $('#rows').innerHTML=table(['#',t('Flag','Nhãn'),...data.headers],cells)+`<div class="row"><p>${hits.length} ${t('rows','dòng')} · ${page+1} / ${Math.max(1,Math.ceil(hits.length/20))}</p><div class="actions"><button id="prev" ${!page?'disabled':''}>${t('Previous','Trước')}</button><button id="next" ${(page+1)*20>=hits.length?'disabled':''}>${t('Next','Sau')}</button></div></div>`
 $('#prev').onclick=()=>{page--;showRows()};$('#next').onclick=()=>{page++;showRows()}
}
function clean(){
 $('#content').innerHTML=`<div class="duo"><div class="box options"><h2>${t('Cleaning rules','Quy tắc làm sạch')}</h2>
 <label><input id="trim" type="checkbox" ${opts.trim?'checked':''}> ${t('Trim surrounding whitespace','Xóa khoảng trắng hai đầu')}</label>
 <label><input id="dedup" type="checkbox" ${opts.dedup?'checked':''}> ${t('Keep the first of each duplicate group','Giữ dòng đầu mỗi nhóm trùng')}</label>
 <label>${t('Missing cells','Ô trống')} <select id="mode">${['keep','median','fill','drop'].map((k,i)=>`<option value="${k}" ${opts.mode===k?'selected':''}>${(vi?['Giữ nguyên','Trung vị cột số','Điền giá trị','Bỏ dòng thiếu']:['Leave unchanged','Numeric median','Fill with value','Drop incomplete rows'])[i]}</option>`).join('')}</select></label>
 <input id="replacement" aria-label="Replacement" maxlength="100" value="${esc(opts.value)}">
 <p>${t('Only the working copy changes. Outliers are never removed automatically.','Chỉ sửa bản làm việc. Không tự động xóa giá trị bất thường.')}</p></div>
 <div class="box"><h2>${t('Preview changes','Xem trước thay đổi')}</h2><div id="preview"></div><div class="actions"><button id="apply" class="primary">${t('Apply changes','Áp dụng')}</button><button id="restore">${t('Restore original','Khôi phục bản gốc')}</button></div></div></div>`
 let candidate,after
 function preview(){
  opts={trim:$('#trim').checked,dedup:$('#dedup').checked,mode:$('#mode').value,value:$('#replacement').value.trim()}
  $('#replacement').hidden=opts.mode!=='fill'
  try{
   if(opts.mode==='fill'&&!opts.value)throw Error('fill')
   candidate=transform(data,opts,report.columns);after=profile(candidate)
   $('#preview').innerHTML=table(['',t('Current','Hiện tại'),t('Preview','Sau sửa')],['total','missing','duplicates','score'].map((k,i)=>[(vi?['Dòng','Ô trống','Trùng','Điểm']:['Rows','Missing','Duplicates','Score'])[i],report[k],after[k]]))
   $('#apply').disabled=false
  }catch(e){$('#preview').textContent=message(e.message);$('#apply').disabled=true}
 }
 $('.options').oninput=preview;preview()
 function commit(d,r){lastRows=null;data=d;report=r;page=0;filter=search='';tab=1;render()}
 $('#apply').onclick=()=>commit(candidate,after)
 $('#restore').onclick=()=>commit(source,profile(source))
}
function issueReport(){
 const rows=[]
 report.flags.forEach((flag,i)=>{
  const add=(type,j)=>rows.push([String(i+1),type,data.headers[j]??'',data.rows[i][j]??''])
  if(flag.duplicate)add('duplicate')
  flag.blank.forEach(j=>add('missing',j))
  flag.outlier.forEach(j=>add('outlier',j))
 })
 return exportCSV({headers:['record_number','issue','column','value'],rows})
}
function save(ext,text,base='datacheck-clean'){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([text],{type:ext==='json'?'application/json':'text/csv;charset=utf-8'}))
 link.download=base+'.'+ext;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
let rules=[]
function checkRows(d,checks){
 const bad=[]
 for(const {column,kind,arg} of checks){
  const j=d.headers.indexOf(column),seen=new Set()
  if(j<0)throw Error('column')
  d.rows.forEach((row,i)=>{
   const x=row[j].trim()
   let fail=false
   if(!x)fail=kind==='required'
   else if(kind==='unique'){fail=seen.has(x);seen.add(x)}
   else if(kind==='min'||kind==='max')fail=!numeric(x)||(kind==='min'?+x<+arg:+x>+arg)
   else if(kind==='date')fail=!/^\d{4}-\d\d-\d\d$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x
   if(fail)bad.push([String(i+1),column,kind,arg,row[j]])
  })
 }
 return bad
}
function validateRules(){
 const names={required:t('Required','Bắt buộc'),unique:t('Unique','Duy nhất'),min:t('Minimum','Tối thiểu'),max:t('Maximum','Tối đa'),date:t('ISO date','Ngày YYYY-MM-DD')}
 const bad=checkRows(data,rules),count=new Set(bad.map(x=>x[0])).size
 const head=[t('Record','Dòng'),t('Column','Cột'),t('Rule','Quy tắc'),t('Limit','Ngưỡng'),t('Value','Giá trị')]
 $('#content').innerHTML=`<section class="box"><h2>${t('Validation rules','Quy tắc kiểm tra')}</h2>
 <p>${t('Rules check the working copy. Blank values only fail Required. Unique flags repeats after the first. Opening another dataset clears the rules.','Kiểm tra bản hiện tại. Ô trống chỉ vi phạm quy tắc Bắt buộc. Duy nhất đánh dấu từ lần trùng thứ hai. Mở tệp mới sẽ xóa quy tắc.')}</p>
 <form class="actions space" id="addRule"><select id="ruleCol" aria-label="${head[1]}">${data.headers.map(x=>'<option>'+esc(x)+'</option>').join('')}</select>
 <select id="ruleKind" aria-label="${head[2]}">${Object.entries(names).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select>
 <input hidden id="bound" type="number" step="any" aria-label="${head[3]}" placeholder="${head[3]}">
 <button class="primary">${t('Add rule','Thêm quy tắc')}</button></form>
 <div class="actions">${rules.map(({column,kind,arg},i)=>`<button style="overflow-wrap:anywhere;white-space:normal" data-rm="${i}">${esc(column)} · ${names[kind]} ${esc(arg)} ×</button>`).join('')}</div>
 <p role="alert" id="ruleError"></p>
 <div class="actions space"><button id="saveRules" ${rules.length?'':'disabled'}>${t('Save rules','Lưu quy tắc')} JSON</button><label style="display:block;min-width:0;max-width:100%">${t('Load rules','Nạp quy tắc')} <input style="display:block;box-sizing:border-box;width:100%;min-width:0" id="loadRules" type="file" accept=".json"></label></div></section>
 <section class="box"><h2>${rules.length?count+' / '+data.rows.length+' '+t('rows flagged','dòng vi phạm'):t('Add a rule to begin','Thêm quy tắc để bắt đầu')}</h2>
 <p>${bad.length} ${t('issues · preview up to 50','lỗi · hiện tối đa 50')}</p>
 <button id="violations" ${bad.length?'':'disabled'}>${t('All violations','Tất cả vi phạm')} CSV</button>
 ${bad.length?table(head,bad.slice(0,50).map(r=>r.map((x,i)=>i===2?names[x]:esc(x)))):''}</section>`
 const err=()=>$('#ruleError').textContent=t('Check columns, numeric limits and duplicate rules. Maximum 20 rules.','Kiểm tra tên cột, ngưỡng số và quy tắc trùng. Tối đa 20 quy tắc.')
 function apply(list){
  if(!Array.isArray(list)||!list.length||list.length>20)return err()
  const seen=new Set()
  for(const item of list){
   if(!item)return err()
   const {column,kind,arg}=item,key=JSON.stringify([column,kind])
   if(!data.headers.includes(column)||typeof kind!=='string'||!Object.hasOwn(names,kind)||typeof arg!=='string'||(['min','max'].includes(kind)?!numeric(arg):arg!=='')||seen.has(key))return err()
   seen.add(key)
  }
  rules=list.map(({column,kind,arg})=>({column,kind,arg}));validateRules()
 }
 $('#ruleKind').onchange=e=>{$('#bound').hidden=!['min','max'].includes(e.target.value);$('#bound').required=!$('#bound').hidden}
 $('#addRule').onsubmit=e=>{e.preventDefault();apply([...rules,{column:$('#ruleCol').value,kind:$('#ruleKind').value,arg:$('#bound').hidden?'':$('#bound').value}])}
 document.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{rules.splice(+b.dataset.rm,1);validateRules()})
 $('#saveRules').onclick=()=>save('json',JSON.stringify(rules,null,2),'datacheck-rules')
 $('#loadRules').onchange=async e=>{
  const el=e.target,f=el.files[0];if(!f)return
  try{if(f.size>100000)throw Error();const a=JSON.parse(await f.text());if(el.isConnected)apply(a)}catch{if(el.isConnected)err()}
 }
 $('#violations').onclick=()=>save('csv',exportCSV({headers:['record','column','rule','limit','value'],rows:bad}),'datacheck-violations')
}

function render(){
 document.documentElement.lang=vi?'vi':'en';$('#lang').textContent=vi?'EN':'VI'
 $('#intro').innerHTML=`<div class="row"><div><div class="label">${t('DATA QUALITY','CHẤT LƯỢNG DỮ LIỆU')}</div><h1>${t('Dataset overview','Tổng quan dữ liệu')}</h1>
 <p>${t('Processed locally in your browser. No file uploads.','Xử lý tại trình duyệt. Không gửi tệp lên máy chủ.')}</p></div>
 <div class="actions"><button id="demo">${t('Load sample','Mở mẫu')}</button><button id="choose" class="primary">${t('Open file','Mở tệp')}</button></div></div>
 <div class="row drop"><div><b>${esc(name())}</b><p>${report.total} ${t('rows','dòng')} · ${report.columns.length} ${t('columns','cột')} ${data!==source?t('· Modified','· Đã sửa'):''}</p></div><p>${t('Drop a file here','Thả tệp vào đây')} · CSV / TSV / XLSX / JSON · 5 MB</p></div>`
 $('#app').innerHTML=metrics(report)+`<p>${formula()}</p>
 <div class="row"><div class="tabs">${(vi?['Phân tích','Xem dòng','Làm sạch','Quy tắc']:['Overview','Rows','Clean','Rules']).map((s,i)=>`<button data-tab="${i}" class="${i===tab?'active':''}">${s}</button>`).join('')}</div>
 <div class="actions"><button id="csv">CSV</button><button id="json">JSON</button><button id="issues" title="${t('Current data, records numbered from 1 without headers','Bản hiện tại, đánh số từ 1 bỏ qua tiêu đề')}">${t('Issues CSV','CSV lỗi')}</button><button id="pdf">${t('Print / PDF','In / PDF')}</button></div></div>
 <div id="content"></div>
 <footer><details><summary>${t('Methods and limits','Phương pháp và giới hạn')}</summary><p class="space">${t('First worksheet only. Flat JSON arrays. Values are exported as text. CSV protects formula-like strings with an apostrophe. Duplicates ignore surrounding spaces. Numeric outliers use 1.5 × IQR for at least four observations. The score is a heuristic, not proof of correctness. To export PDF select Save as PDF in the print dialog.', 'Chỉ đọc trang Excel đầu tiên và JSON dạng mảng đối tượng phẳng. Xuất giá trị dạng văn bản. CSV thêm dấu nháy đơn trước chuỗi giống công thức. So trùng sau khi bỏ khoảng trắng hai đầu. Ngoại lệ số theo 1,5 × IQR với ít nhất 4 giá trị. Điểm chỉ mang tính tham khảo. Chọn Lưu dưới dạng PDF trong hộp thoại in.')}</p></details></footer>
 <section id="print"><h1>DataCheck · ${esc(name())}</h1><p>${report.total} × ${report.columns.length} · ${new Date().toISOString().slice(0,10)}</p>${metrics(report)}<p>${formula()} · 1.5 × IQR</p>${summary(true)}</section>`
 $('#choose').onclick=()=>$('#upload').click()
 $('#demo').onclick=()=>{request++;reset(sample,'')}
 const zone=$('.drop')
 zone.ondragover=e=>{e.preventDefault();zone.classList.add('over')}
 zone.ondragleave=()=>zone.classList.remove('over')
 zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');loadFile(e.dataTransfer.files[0])}
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=+b.dataset.tab;render()})
 $('#csv').onclick=()=>save('csv',exportCSV(data))
 $('#json').onclick=()=>save('json',JSON.stringify(data.rows.map(r=>Object.fromEntries(data.headers.map((h,j)=>[h,r[j]]))),null,2))
 $('#issues').disabled=!(report.missing+report.duplicates+report.outliers)
 $('#issues').onclick=()=>save('csv',issueReport(),'datacheck-issues')
 $('#pdf').onclick=()=>window.print()
 ;[overview,records,clean,validateRules][tab]()
}
$('#lang').onclick=()=>{vi=!vi;render()}
$('#upload').onchange=e=>{loadFile(e.target.files[0]);e.target.value=''}
render()
