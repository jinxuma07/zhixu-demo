// 课程项目核心算法。所有排序都通过稳定归并排序执行。
export class HashTable {
  constructor(size=97){ this.buckets=Array.from({length:size},()=>[]); this.size=0; }
  hash(key){let h=0;for(const c of String(key)) h=(h*31+c.charCodeAt(0))%this.buckets.length;return h;}
  set(key,value){const bucket=this.buckets[this.hash(key)],old=bucket.find(x=>x[0]===key);if(old)old[1]=value;else{bucket.push([key,value]);this.size++;}return this;}
  get(key){return this.buckets[this.hash(key)].find(x=>x[0]===key)?.[1];}
}
export function mergeSort(items,compare=(a,b)=>a-b){
  if(items.length<2)return items.slice();
  const mid=Math.floor(items.length/2),left=mergeSort(items.slice(0,mid),compare),right=mergeSort(items.slice(mid),compare),out=[];
  let i=0,j=0;while(i<left.length&&j<right.length)out.push(compare(left[i],right[j])<=0?left[i++]:right[j++]);
  return out.concat(left.slice(i),right.slice(j));
}
// KMP 子串匹配，中文姓名、班级、课程均可模糊检索。
export function kmp(text,pattern){
  text=String(text).toLocaleLowerCase();pattern=String(pattern).toLocaleLowerCase();if(!pattern)return true;
  const lps=Array(pattern.length).fill(0);for(let i=1,j=0;i<pattern.length;){if(pattern[i]===pattern[j])lps[i++]=++j;else if(j)j=lps[j-1];else i++;}
  for(let i=0,j=0;i<text.length;){if(text[i]===pattern[j]){i++;j++;if(j===pattern.length)return true;}else if(j)j=lps[j-1];else i++;}return false;
}
export class Queue {
  constructor(items=[]){this.head=null;this.tail=null;this.length=0;items.forEach(x=>this.enqueue(x));}
  enqueue(value){const node={value,next:null};if(this.tail)this.tail.next=node;else this.head=node;this.tail=node;this.length++;}
  dequeue(){if(!this.head)return undefined;const v=this.head.value;this.head=this.head.next;if(!this.head)this.tail=null;this.length--;return v;}
}
export class MinHeap {
  constructor(compare=(a,b)=>a-b){this.items=[];this.compare=compare;}
  push(x){const a=this.items;a.push(x);let i=a.length-1;while(i){const p=(i-1)>>1;if(this.compare(a[p],a[i])<=0)break;[a[p],a[i]]=[a[i],a[p]];i=p;}}
  pop(){const a=this.items;if(!a.length)return undefined;const top=a[0],last=a.pop();if(a.length){a[0]=last;let i=0;while(true){let j=i,l=2*i+1,r=l+1;if(l<a.length&&this.compare(a[l],a[j])<0)j=l;if(r<a.length&&this.compare(a[r],a[j])<0)j=r;if(j===i)break;[a[i],a[j]]=[a[j],a[i]];i=j;}}return top;}
}
// 有向无环图的拓扑排序，给出先修课程学习顺序并检测循环依赖。
export function topologicalSort(courses){const indegree=new Map(courses.map(x=>[x.id,0])),next=new Map(courses.map(x=>[x.id,[]]));for(const c of courses)for(const p of c.prerequisites||[]){if(!indegree.has(p))throw Error('先修课程不存在');indegree.set(c.id,indegree.get(c.id)+1);next.get(p).push(c.id);}const q=new Queue(courses.filter(c=>indegree.get(c.id)===0).map(c=>c.id)),out=[];while(q.length){const id=q.dequeue();out.push(id);for(const n of next.get(id)){indegree.set(n,indegree.get(n)-1);if(!indegree.get(n))q.enqueue(n);}}if(out.length!==courses.length)throw Error('先修课程存在循环依赖');return out;}
export function gpa(score){return score<60?0:Math.min(4,1+(score-60)/10);}
export const defaultWeights={regular:30,midterm:20,final:50};
export function finalScore(g,w=defaultWeights){return Math.round((g.regular*w.regular+g.midterm*w.midterm+g.final*w.final)/10)/10;}
export function parseCSV(source){
  source=source.replace(/^\uFEFF/,'');const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<source.length;i++){const c=source[i];if(c==='"'){if(quoted&&source[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&source[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';}else cell+=c;}
  if(quoted)throw Error('CSV 引号不成对');row.push(cell);if(row.some(x=>x.trim()))rows.push(row);
  if(rows.length<2)throw Error('CSV 需要表头和至少一条数据');const headers=rows.shift().map(x=>x.trim());if(new Set(headers).size!==headers.length)throw Error('CSV 表头不能重复');
  return rows.map((r,i)=>{if(r.length!==headers.length)throw Error(`第 ${i+2} 行列数与表头不一致`);return Object.fromEntries(headers.map((h,j)=>[h,r[j].trim()]));});
}
