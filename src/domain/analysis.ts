import type { Item, Parameters, PlotBlock, Result } from '../core/types'

type Fragment={page:number; column:number; span:number; top:number; height:number; lines:number}
const show=(x:number)=>Number(x.toFixed(2))

export function evaluate(items:Item[],parameters:Parameters):Result {
  const [width,height,columns,gutter,char,line,fragment,pages]=['width','height','columns','gutter','char','line','fragment','pages'].map(key=>Number(parameters[key]))
  const colWidth=(width-(columns-1)*gutter)/columns
  const valid=[width,height,columns,gutter,char,line,fragment,pages,colWidth].every(value=>Number.isFinite(value)&&value>0)
    && Number.isInteger(columns)&&columns<=5&&Number.isInteger(pages)&&pages<=20&&colWidth>=char&&height>=line
  const surface=valid?Array.from({length:pages},()=>Array<number>(columns).fill(0)):[]
  let page=0
  let column=0
  let unplaced=0
  let unplacedLines=0
  let orphans=0
  let issues=0
  const blocks:PlotBlock[]=[]
  const findings:Result['findings']=[]
  const marks:Result['plot']['marks']=[]
  const move=(step:number)=>{
    column+=step
    if (column>=columns) { column=0; page++ }
  }
  const preview=(placement:Fragment,title:string,warn:boolean)=>{
    if (placement.page!==0) return
    blocks.push({x:placement.column*(colWidth+gutter),y:placement.top,
      width:placement.span*colWidth+(placement.span-1)*gutter,height:placement.height,label:title,tone:warn?'warn':'good'})
  }

  for (const item of valid?[...items].sort((a,b)=>Number(a.values.order)-Number(b.values.order)):[]) {
    const [letters,span,image]=['letters','span','height'].map(key=>Number(item.values[key]))
    const isImage=item.values.kind==='插图'
    const tooWide=!Number.isInteger(span)||span<1||span>columns
    if (tooWide||!Number.isInteger(letters)||letters<0||!Number.isFinite(image)||image<0||(isImage&&image===0)||(!isImage&&!letters)) {
      issues++
      findings.push({id:item.id,title:item.name,detail:'检查跨栏、字数和净图高。正文须有字数，插图须有正图高。',value:'待核对参数',tone:'warn',unplacedLines:0})
      continue
    }
    const measure=span*colWidth+(span-1)*gutter
    const lines=Math.ceil(letters/Math.floor(measure/char))
    const placed:Fragment[]=[]
    let remaining=lines
    if (isImage || span>1) {
      const amount=(isImage?image+2:0)+line*lines
      while (page<pages && amount<=height+1e-9) {
        if (column+span>columns) { move(columns-column);continue }
        const row=surface[page]
        const top=Math.max(...row.slice(column,column+span))
        if (top+amount>height+1e-9) { move(1);continue }
        placed.push({page,column,span,top,height:amount,lines})
        row.fill(top+amount,column,column+span)
        remaining=0
        break
      }
    } else {
      while (page<pages && remaining>0) {
        const top=surface[page][column]
        const take=Math.min(remaining,Math.floor((height-top+1e-9)/line))
        if (take>0) {
          const amount=take*line
          placed.push({page,column,span,top,height:amount,lines:take})
          surface[page][column]+=amount
          remaining-=take
        }
        if (remaining>0) move(1)
      }
    }
    const missing=remaining>0 || isImage&&!placed.length
    const lone=!missing && placed.length>1 && (placed[0].lines<fragment || placed[placed.length-1].lines<fragment)
    if (missing) unplaced++
    if (missing) unplacedLines+=remaining
    if (lone) orphans++
    for (const where of placed) preview(where,item.name,missing||lone)
    const positions=placed.map(part=>`第 ${part.page+1} 页·第 ${part.column+1} 栏${part.span>1?`起跨 ${part.span} 栏`:''} ${part.lines} 行`)
    findings.push({id:item.id,title:item.name,detail:`${positions.join('、')||'无可容纳位置'}${missing?` · 未排 ${remaining} 行`:lone?' · 跨栏首段或末段行数不足':''}`,
      value:missing?'需要增容':lone?'需调整断点':`${lines} 行已排`,tone:missing||lone?'warn':'good',unplacedLines:missing?remaining:0})
    marks.push({label:item.name,value:placed.reduce((sum,part)=>sum+part.height,0),group:item.group})
  }
  const firstPage=valid?Math.max(...surface[0]):0
  return {
    headline:!items.length?'待录入图文顺序':!valid?'请核对版心几何':unplaced||issues?'版心容量需调整':orphans?'段落断点需调整':'图文均能排入版心',
    summary:valid?`每栏 ${show(colWidth)} mm，单栏每行约 ${Math.floor(colWidth/char)} 字，版样从第 1 页开始。`:'确认栏数、页面数并预留至少一行一字的空间。',
    metrics:[
      {label:'续排待处理',value:`${unplaced+issues} 块`,detail:'容量不足或单块规格不完整'},
      {label:'孤行风险',value:`${orphans} 段`,detail:'跨栏或跨页片段少于要求行数'},
      {label:'未排行数',value:`${unplacedLines} 行`,detail:'跨栏或跨页后仍未容纳的行数'},
      {label:'首页最大占高',value:valid?`${show(firstPage)} / ${height} mm`:'—',detail:'从首页各栏取最大值'},
    ],
    findings,
    plot:{title:'首页分栏占位与各块排版高度',unit:'mm',variant:'bars',marks,layout:valid&&blocks.length?{width,height,blocks}:undefined},
    unplacedLines,
  }
}
