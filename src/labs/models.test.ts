import {describe,it,expect} from 'vitest';
import {initialLinks,findRoute,packetize,reassemble,emptyParts,bootIssue,arrayOffset,updateCell,addItem,removeItem} from './models';
describe('network model',()=>{
  it('routes packets along connected devices and reassembles out-of-order arrivals',()=>{
    const packets=packetize('HELLO WORLD',initialLinks,1,6);
    expect(packets).toHaveLength(3);
    expect(packets[0].route).not.toEqual(packets[1].route);
    expect(packets[1].arrival).toBeLessThan(packets[0].arrival);
    expect(reassemble([...packets].reverse())).toBe('HELLO WORLD');
  });
  it('rejects unreachable destinations',()=>{expect(findRoute([[1,2]],1,3)).toEqual([]);expect(packetize('hello',[],1,2)).toEqual([]);});
});
describe('hardware model',()=>{
  it('checks required components and socket/memory compatibility',()=>{
    expect(bootIssue(emptyParts)).not.toBeNull();
    const complete={board:'AM5',cpu:'AM5',ram:'DDR5',storage:'SSD',rom:true,power:true,display:true} as const;
    expect(bootIssue(complete)).toBeNull();
    expect(bootIssue({...complete,cpu:'LGA1700'})).toContain('socket');
    expect(bootIssue({...complete,ram:'DDR4'})).toContain('DDR5');
  });
});
describe('data structure model',()=>{
  it('supports both index bases and checks array boundaries',()=>{
    expect(arrayOffset(1,2,3,4,1)).toBe(1);
    expect(arrayOffset(2,3,3,4,0)).toBe(11);
    expect(arrayOffset(3,0,3,4,0)).toBe(-1);
    expect(updateCell([1,2],0,8)).toEqual([8,2]);
    expect(updateCell([1,2],2,8)).toEqual([1,2]);
  });
  it('implements LIFO and FIFO with bounded capacity',()=>{
    expect(addItem([1,2],3,2)).toEqual([1,2]);
    expect(removeItem([1,2,3],'stack')).toEqual({values:[1,2],removed:3});
    expect(removeItem([1,2,3],'queue')).toEqual({values:[2,3],removed:1});
    expect(removeItem([],'stack').removed).toBeUndefined();
  });
});
