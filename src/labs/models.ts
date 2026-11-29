export type DeviceKind = 'computer' | 'switch' | 'router' | 'server';
export type Device = { id: number; kind: DeviceKind; x: number; y: number };
export type Link = [number, number];
export type Packet = { number: number; payload: string; route: number[]; arrival: number; check: number };
export const initialDevices: Device[] = [
  {id:1,kind:'computer',x:12,y:50},{id:2,kind:'switch',x:30,y:50},
  {id:3,kind:'router',x:49,y:24},{id:4,kind:'router',x:49,y:76},
  {id:5,kind:'router',x:71,y:50},{id:6,kind:'server',x:90,y:50},
];
export const initialLinks: Link[] = [[1,2],[2,3],[2,4],[3,5],[4,5],[5,6]];
export const kindNames: Record<DeviceKind,string> = {computer:'Computer',switch:'Switch',router:'Router',server:'Server'};
export const ipAddress=(id:number)=>'192.168.1.'+id;
export const ipv6Address=(id:number)=>'2001:db8::'+id.toString(16);
export const macAddress=(id:number)=>'02:00:00:00:00:'+id.toString(16).padStart(2,'0').toUpperCase();
export function findRoute(links: readonly Link[], source:number, destination:number):number[] {
  const queue:number[][]=[[source]], seen=new Set([source]);
  while(queue.length){
    const path=queue.shift()!, last=path[path.length-1]!;
    if(last===destination)return path;
    for(const [a,b] of links){
      const next=a===last?b:b===last?a:null;
      if(next!==null&&!seen.has(next)){seen.add(next);queue.push([...path,next]);}
    }
  }
  return [];
}
export function packetize(text:string, links:readonly Link[], source:number, destination:number):Packet[]{
  const primary=findRoute(links,source,destination);
  if(source===destination||primary.length<2)return [];
  let alternative:number[]=[];
  for(let i=1;i<primary.length-1&&!alternative.length;i++){
    const a=primary[i]!,b=primary[i+1]!;
    alternative=findRoute(links.filter(([x,y])=>!((x===a&&y===b)||(x===b&&y===a))),source,destination);
  }
  const chars=Array.from(text), packets:Packet[]=[];
  for(let i=0;i<chars.length;i+=4){
    const payload=chars.slice(i,i+4).join(''), number=packets.length+1;
    const route=number%2===0&&alternative.length?alternative:primary;
    const arrival=(route.length-1)*3+(number%2===1?4:0)+Math.floor(number/2);
    const check=Array.from(new TextEncoder().encode(payload)).reduce((sum,n)=>(sum+n)%256,0);
    packets.push({number,payload,route,arrival,check});
  }
  return packets;
}
export function reassemble(packets:readonly Packet[]):string{
  return [...packets].sort((a,b)=>a.number-b.number).map(p=>p.payload).join('');
}
export type Socket='AM5'|'LGA1700';
export type Parts={board:Socket|null;cpu:Socket|null;ram:'DDR4'|'DDR5'|null;storage:'SSD'|'HDD'|null;rom:boolean;power:boolean;display:boolean};
export const emptyParts:Parts={board:null,cpu:null,ram:null,storage:null,rom:false,power:false,display:false};
export function bootIssue(p:Parts):string|null{
  if(!p.power)return 'Install a power supply.';
  if(!p.board||!p.cpu)return 'Install a motherboard and CPU.';
  if(p.board!==p.cpu)return 'CPU socket does not match the motherboard.';
  if(!p.ram)return 'Install RAM.';
  if(p.board==='AM5'&&p.ram!=='DDR5')return 'This AM5 board requires DDR5 memory.';
  if(p.board==='LGA1700'&&p.ram!=='DDR4')return 'This example LGA1700 board uses DDR4 slots.';
  if(!p.rom)return 'Install firmware (ROM).';
  if(!p.storage)return 'Install secondary storage containing an operating system.';
  if(!p.display)return 'Connect a display to observe startup.';
  return null;
}
export const bootSteps=[
  'Power supply delivers power to the motherboard.',
  'CPU executes startup firmware from non-volatile ROM.',
  'Firmware performs hardware checks and locates the boot device.',
  'Operating system instructions and data are loaded from secondary storage into RAM.',
  'CPU executes operating system instructions. The computer is ready.',
];
export function arrayOffset(row:number,column:number,rows:number,columns:number,base:number):number{
  if(!Number.isInteger(row)||!Number.isInteger(column)||row<base||column<base||row>=rows+base||column>=columns+base)return -1;
  return (row-base)*columns+column-base;
}
export function updateCell(values:readonly number[],index:number,value:number):number[]{
  if(!Number.isInteger(index)||index<0||index>=values.length||!Number.isSafeInteger(value))return [...values];
  return values.map((n,i)=>i===index?value:n);
}
export function addItem(values:readonly number[],value:number,capacity=8):number[]{
  return values.length>=capacity||!Number.isSafeInteger(value)?[...values]:[...values,value];
}
export function removeItem(values:readonly number[],kind:'stack'|'queue'):{values:number[];removed:number|undefined}{
  return kind==='stack'?{values:values.slice(0,-1),removed:values.at(-1)}:{values:values.slice(1),removed:values[0]};
}
