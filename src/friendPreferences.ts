import type {Store,Person} from './calc.ts';
export function occasionalIds(s:Store){return new Set((s.occasionalFriendIds??[]).filter(id=>id!=='me'));}
export function friendSections(s:Store){
 const occasional=occasionalIds(s);
 return {regular:s.friends.filter(p=>!occasional.has(p.id)),occasional:s.friends.filter(p=>occasional.has(p.id))};
}
/** Move only within the current frequency section. All receipt snapshots,
 * group membership, IDs and ledger entries remain untouched. */
export function moveFriend(s:Store,id:string,direction:-1|1):Store{
 const sections=friendSections(s),section=sections.occasional.some(p=>p.id===id)?sections.occasional:sections.regular;
 const index=section.findIndex(p=>p.id===id),other=section[index+direction];
 if(index<0||!other)return s;
 const friends=[...s.friends],a=friends.findIndex(p=>p.id===id),b=friends.findIndex(p=>p.id===other.id);
 [friends[a],friends[b]]=[friends[b],friends[a]];
 return {...s,friends};
}
export function setOccasional(s:Store,id:string,value:boolean):Store{
 if(id==='me'||!s.friends.some(p=>p.id===id))return s;
 const ids=occasionalIds(s);if(ids.has(id)===value)return s;
 if(value)ids.add(id);else ids.delete(id);
 // Append to the destination section, without changing its current order.
 const friend=s.friends.find(p=>p.id===id)!;
 return {...s,occasionalFriendIds:[...ids],friends:[...s.friends.filter(p=>p.id!==id),friend]};
}
export function pickerFriends(s:Store,selected:Person[],query=''){
 const chosen=new Set(selected.map(p=>p.id)),q=query.trim().toLowerCase(),sections=friendSections(s);
 const matches=(p:Person)=>!chosen.has(p.id)&&(!q||p.name.toLowerCase().includes(q));
 return {regular:sections.regular.filter(matches),occasional:sections.occasional.filter(matches)};
}
