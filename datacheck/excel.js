// Read the first worksheet of ordinary unencrypted OOXML workbooks locally.
async function fromXLSX(buffer){
  const dv=new DataView(buffer),decode=b=>new TextDecoder().decode(b)
  const u16=i=>dv.getUint16(i,true),u32=i=>dv.getUint32(i,true)
  let p=buffer.byteLength-22
  while(p>=0&&u32(p)!==0x06054b50)p--
  if(p<0||u16(p+10)>2000)throw Error('xlsx')
  const files=new Map(),count=u16(p+10)
  p=u32(p+16)
  for(let i=0;i<count;i++){
    if(u32(p)!==0x02014b50)throw Error('xlsx')
    const name=decode(buffer.slice(p+46,p+46+u16(p+28)))
    files.set(name,{offset:u32(p+42),size:u32(p+20),method:u16(p+10)})
    p+=46+u16(p+28)+u16(p+30)+u16(p+32)
  }
  let remaining=16000000
  async function xml(name){
    const f=files.get(name)
    if(!f||![0,8].includes(f.method))throw Error('xlsx')
    const start=f.offset+30+u16(f.offset+26)+u16(f.offset+28)
    let stream=new Blob([buffer.slice(start,start+f.size)]).stream()
    if(f.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
    const reader=stream.getReader(),chunks=[]
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      remaining-=value.length
      if(remaining<0){await reader.cancel();throw Error('limit')}
      chunks.push(value)
    }
    const text=await new Blob(chunks).text()
    if(text.includes('<!DOCTYPE'))throw Error('xlsx')
    const root=new DOMParser().parseFromString(text,'application/xml')
    if(root.querySelector('parsererror'))throw Error('xlsx')
    return root
  }
  const nodes=(root,name)=>Array.from(root.getElementsByTagNameNS('*',name))
  const txt=node=>nodes(node,'t').map(x=>x.textContent).join('')
  const book=await xml('xl/workbook.xml')
  const id=nodes(book,'sheet')[0].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')
  const rel=nodes(await xml('xl/_rels/workbook.xml.rels'),'Relationship').find(x=>x.getAttribute('Id')===id)
  const target=rel.getAttribute('Target')
  const sheet=await xml(target.startsWith('/')?target.slice(1):'xl/'+target)
  const strings=files.has('xl/sharedStrings.xml')?nodes(await xml('xl/sharedStrings.xml'),'si').map(txt):[]
  const dates=new Map()
  if(files.has('xl/styles.xml')){
    const styles=await xml('xl/styles.xml')
    const formats=new Map(nodes(styles,'numFmt').map(x=>[x.getAttribute('numFmtId'),x.getAttribute('formatCode')]))
    const xfs=nodes(styles,'cellXfs')[0]
    if(xfs)nodes(xfs,'xf').forEach((x,i)=>{
      const n=x.getAttribute('numFmtId'),pattern=formats.get(n)||''
      if(([14,15,16,17].includes(+n)||/y.*[md]|d.*[my]/i.test(pattern))&&!/[hs]/i.test(pattern))dates.set(i,true)
    })
  }
  const old=['true','1'].includes(nodes(book,'workbookPr')[0]?.getAttribute('date1904'))
  const rows=[]
  let width=0
  for(const row of nodes(sheet,'row')){
    const cells=[]
    for(const c of nodes(row,'c')){
      const letters=c.getAttribute('r').match(/^[A-Z]+/)[0]
      const j=[...letters].reduce((a,k)=>26*a+k.charCodeAt(0)-64,0)-1
      if(j>=100)throw Error('limit')
      const type=c.getAttribute('t'),raw=nodes(c,'v')[0]?.textContent??''
      if(nodes(c,'f').length&&!raw)throw Error('formula')
      let value=raw
      if(type==='s')value=strings[+raw]
      else if(type==='inlineStr')value=txt(c)
      else if(type==='b')value=raw==='1'?'true':'false'
      else if(raw&&(!type||type==='n')&&dates.has(+c.getAttribute('s'))&&Number.isInteger(+raw)){
        const base=old?24107:(+raw<60?25568:25569)
        value=new Date((+raw-base)*86400000).toISOString().slice(0,10)
      }
      cells[j]=value
    }
    if(cells.some(x=>x!=='')){width=Math.max(width,cells.length);rows.push(cells)}
    if(rows.length>20001||width*(rows.length-1)>300000)throw Error('limit')
  }
  return verify(rows.map(r=>Array.from({length:width},(_,i)=>r[i]??'')))
}
