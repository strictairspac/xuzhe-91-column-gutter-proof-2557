import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {key:'order',label:'图文顺序',type:'number',min:1,max:999},
  {key:'kind',label:'稿件类型',type:'select',options:['正文','插图']},
  {key:'letters',label:'正文或图注字数',type:'number',min:0,max:10000,unit:'字'},
  {key:'span',label:'占用栏数',type:'number',min:1,max:5,unit:'栏'},
  {key:'height',label:'净图高（正文填 0）',type:'number',min:0,max:300,unit:'mm'},
]
const entry=(order:number,kind:string,letters:number,span:number,height:number):Item['values']=>({order,kind,letters,span,height})

export const seedRecords:Item[] = [
  {id:'C-01',name:'银树街庭院导语',group:'报道开篇',values:entry(1,'正文',216,1,0),note:'句末保留一条活动日期。'},
  {id:'C-02',name:'庭院夜读合照',group:'照片与图注',values:entry(2,'插图',33,2,31),note:'图注含地点和摄影署名。'},
  {id:'C-03',name:'周末故事角',group:'社区访谈',values:entry(3,'正文',37,1,0),note:'配合照片的单段短讯。'},
  {id:'C-04',name:'旧门牌采集短记',group:'社区访谈',values:entry(4,'正文',593,1,0),note:'连续访谈正文，遇到栏底允许续排。'},
  {id:'C-05',name:'便民修补台相片',group:'照片与图注',values:entry(5,'插图',24,1,38),note:'给图注保留一行姓名。'},
  {id:'C-06',name:'下月轮值与场地',group:'实用信息',values:entry(6,'正文',361,1,0),note:'收束段不预留附录页。'},
]
