import type { Field, Scenario } from '../core/types'

export const controls:Field[] = [
  {key:'width',label:'版心宽',type:'number',min:50,max:360,unit:'mm'},
  {key:'height',label:'版心高',type:'number',min:40,max:420,unit:'mm'},
  {key:'columns',label:'分栏数',type:'number',min:1,max:5},
  {key:'gutter',label:'栏间距',type:'number',min:1,max:25,unit:'mm'},
  {key:'char',label:'平均字宽',type:'number',min:1,max:12,unit:'mm',step:0.1},
  {key:'line',label:'行高',type:'number',min:1,max:20,unit:'mm',step:0.1},
  {key:'fragment',label:'跨栏首末片段最少行数',type:'number',min:2,max:5,unit:'行'},
  {key:'pages',label:'可用页面',type:'number',min:1,max:20,unit:'页'},
]
export const scenarios:Scenario[] = [
  {name:'双栏初排档',description:'保留双栏和两页，采用口述稿常用字号。',values:{width:170,height:221,columns:2,gutter:6,char:4,line:5,fragment:2,pages:2}},
  {name:'三栏短版',description:'压成单页三栏插页，复核文块溢出和孤行。',values:{width:136,height:87,columns:3,gutter:8,char:4.5,line:6,fragment:3,pages:1}},
  {name:'活动大字单页',description:'改成宽双栏并增大行距，再查结尾是否需要移版。',values:{width:180,height:179,columns:2,gutter:7,char:5.8,line:7,fragment:2,pages:1}},
]
