/* In-memory lookup. No changes to ship objects, no network or persistent storage. */
;(function (scope) {
'use strict'
const reading="__READINGS__"
const regions={
  USA:'美系 美国 美 US USA American 美利坚',
  Germany:'德系 德国 德 Germany German',
  Japan:'日系 日本 日 Japan Japanese',
  Russia:'苏系 苏联 苏 俄系 俄国 俄 俄罗斯 Russia USSR Russian Soviet',
  United_Kingdom:'英系 英国 英 Britain British UK UnitedKingdom',
  France:'法系 法国 法 France French',
  Italy:'意系 意大利 意 Italy Italian',
  Pan_Asia:'泛亚系 泛亚 亚系 中系 中国 PanAsia',
  Pan_America:'泛美系 泛美 PanAmerica',
  Commonwealth:'英联系 英联邦 英联邦系 Commonwealth',
  Europe:'泛欧系 泛欧 欧系 欧洲 Europe',
  Netherlands:'荷系 荷兰 荷 Netherlands Dutch',
  Spain:'西系 西班牙 Spain Spanish'
}
const nick={
  PJSB018:'大和号 大河 大和本体 ymt yama',
  PJSB700:'ARP大和 苍蓝大和 arpdahe arpdh',
  PJSB705:'ARP金刚',PJSB706:'ARP雾岛',PJSB707:'ARP榛名',PJSB708:'ARP比叡',
  PJSB509:'武藏号 wuzang wz', PJSB010:'zhangmen zm',
  PJSB111:'萨摩号 samuo',PJSB510:'敷岛号',PZSB709:'th taixing',
  PASB017:'蒙大拿号 蒙大娜 蒙大纳 蒙大 蒙大拿本体 monty',
  PASB110:'佛蒙特号 fomengte',PASB018:'衣阿华 爱荷华',
  PASB012:'北卡 nc bk',PASB001:'南卡 sc nk',PASB510:'俄亥俄号 俄亥',
  PASB518:'麻省 马萨 马萨诸塞州',PASB508:'阿拉巴马号 阿拉',
  PASB710:'elegang',PASB519:'奇尔',PASB539:'伊州',PASB210:'路易斯安娜',
  PGSB108:'俾斯麦号 俾斯麥 毕斯麦 卑斯麦 BS',PGSB002:'铁必制 提子 北宅 tirp',
  PGSB110:'大选帝候 大选 大侯 GK',PGSB210:'施里芬号 施利芬 施莉芬 施里分 十里芬',
  PGSB920:'施利芬 施莉芬 施里分 十里芬',PGSB310:'普鲁士号',
  PGSB109:'大帝 腓特烈 FDG', PGSB507:'沙恩',PGSB509:'波美',
  PRSB110:'克林姆林 克里姆林宫 克林姆林宫 克宫 克里',PRSB108:'海参崴',
  PFSB110:'法兰西共和国 repu',PFSB510:'勃艮地',PFSB518:'让巴尔号 jb',
  PBSB210:'圣文 森特',PBSB107:'乔五 KGV',PISB110:'哥伦布 哥伦布号 glb',
  PISB510:'劳里亚 lly',PISB109:'lebantuo',PISB108:'维内托 vv',
  PASS210:'巴劳 巴劳针 鲍劳',PASS510:'加托 小猫 gato',
  PJSS518:'伊56 伊五六 伊五十六',PJSS720:'伊56改 伊56 44版',PGSS510:'优4501',
  PGSS210:'优2501',PGSS208:'优190',PGSS206:'优69'
}
const cache=new WeakMap()
function norm(v){
 return String(v??'').toLowerCase().normalize('NFKD').replace(/u\u0308/g,'v').replace(/[\u0300-\u036f]/g,'').replace(/[ł]/g,'l').replace(/ø/g,'o').replace(/ß/g,'ss').replace(/[^0-9a-z\u3400-\u9fff]+/g,'')
}
const territory=new Map()
for(const [region,terms] of Object.entries(regions)){
 for(const t of terms.split(' '))territory.set(norm(t),region)
}
const prefixes=[...territory.keys()].filter(x=>/[\u3400-\u9fff]/.test(x)&&x.length>1).sort((a,b)=>b.length-a.length)
const nums=['零','一','二','三','四','五','六','七','八','九','十','十一']
const rom=['','i','ii','iii','iv','v','vi','vii','viii','ix','x','xi']
function tier(s){
 if(/^([1-9]|1[01])$/.test(s))return +s
 if(s==='超级'||s==='超舰'||s==='超战'||s==='超船'||s==='超')return 11
 return Math.max(nums.indexOf(s),rom.indexOf(s))
}
function nation(o){return regions[o.nation??o]?.split(' ')[0]||o.nation||''}
function index(item){
 let found=cache.get(item)
 if(found)return found
 const [p='',q='']=reading[item.id]||[]
 const fields=[item.cn||item.name,item.en||item.name,item.id,p,q,item.py,...(nick[item.id]||'').split(' ')]
 const keys=[...new Set(fields.map(norm).filter(Boolean))]
 const name=norm(item.cn||item.name)
 const en=norm(item.en||item.name)
 const id=norm(item.id)
 found={item,keys,name,en,id,p:norm(p),q:norm(q)}
 cache.set(item,found)
 return found
}
function parse(text){
 let country='',level=0,kind='',terms=[]
 let s=String(text??'').normalize('NFKC').trim().toLowerCase().replace(/united[\s_]+kingdom/g,'unitedkingdom')
 s=s.replace(/(十一|[一二三四五六七八九十]|1[01]|[1-9]|x[i]?|ix|vi{1,3}|iv|v|i{1,3})\s*[级級阶階]|超级舰艇|超级战舰|超战|超舰|超级|超船/g,(t,n)=>{
  level=n?tier(n):11
  return ' '
 })
 s=s.replace(/额外模式|测试服|额外|测试|常规范围|常规/g,t=>{kind=t.startsWith('常规')?'normal':'extra';return ' '})
 for(const word of s.split(/[\s,，/]+/)){
  let w=norm(word)
  if(!w)continue
  if(territory.has(w)){country=territory.get(w);continue}
  for(const key of prefixes){
   if(w.startsWith(key)){country=territory.get(key);w=w.slice(key.length);break}
  }
  if(!w)continue
  const n=tier(w.replace(/^t(?=\d)/,''))
  if(n>0&&!(terms.length&&/^\d+$/.test(w))&&!/^[iv]$/.test(w)){level=n;continue}
  terms.push(w)
 }
 return {country,level,kind,terms}
}
function score(r,needle){
 if(!needle)return 1
 if(r.id===needle)return 1300
 if(r.name===needle||r.en===needle)return 1250
 if(r.p===needle||r.q===needle)return 1200
 let best=0
 for(const name of r.keys){
  const i=name.indexOf(needle)
  if(i<0)continue
  const official=name===r.name||name===r.en||name===r.id
  const rank=i===0?(name.length===needle.length?1120:official?1050:915):(official?790:670)
  const s=rank-name.length-2*i
  if(s>best)best=s
 }
 return best
}
function find(list,text,limit=500){
 const cap=Math.max(0,Math.trunc(limit))
 if(!cap||!list.length)return []
 if(!String(text??'').trim())return list.slice(0,cap)
 const {country,level,kind,terms}=parse(text),needle=terms.join('')
 if(!country&&!level&&!kind&&!needle)return []
 const raw=norm(text)
 const hits=[]
 for(const item of list){
  const row=index(item)
  const exact=raw===row.name||raw===row.en||raw===row.id
  if(!exact&&((country&&item.nation!==country)||(level&&+item.tier!==level)||(kind&&(!!item.extra!==(kind==='extra')))))continue
  let n=exact?1350:score(row,needle)
  if(!n&&terms.length>1&&terms.length<=7){
   let all=0
   for(const term of terms){
    const rank=score(row,term)
    if(!rank){all=0;break}
    all+=rank
   }
   n=all/terms.length*.7
  }
  if(n)hits.push({item,n:n-(item.extra?1:0)})
 }
 hits.sort((a,b)=>b.n-a.n)
 return hits.slice(0,cap).map(hit=>hit.item)
}
function warm(list){for(const item of list)index(item)}
scope.ShipSearch=Object.freeze({find,nation,warm})
})(typeof window==='object'?window:globalThis);
