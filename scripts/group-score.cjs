// Offline reference model only. Not shipped to browser; server must enforce membership.
function groupSummary(questionIds,members){
 if(!Array.isArray(questionIds)||questionIds.length!==10||new Set(questionIds).size!==10||!questionIds.every(Number.isSafeInteger))throw Error('Exactly ten unique questions');
 if(!Array.isArray(members)||members.length>20||new Set(members.map(m=>m.id)).size!==members.length)throw Error('Invalid membership');
 const completed=members.filter(m=>m.consent===true&&questionIds.every(id=>Number.isInteger(m.answers?.[id])&&m.answers[id]>=0&&m.answers[id]<=3));
 if(completed.length<3)return {status:'pending',completed:completed.length};
 const pairs=[];let sum=0;
 for(let i=0;i<completed.length;i++)for(let j=i+1;j<completed.length;j++){
  const a=completed[i],b=completed[j],same=questionIds.filter(id=>a.answers[id]===b.answers[id]).length;
  pairs.push({a:a.id,b:b.id,percent:same*10});sum+=same;
 }
 return {status:'ready',completed:completed.length,percent:Math.round(100*sum/(pairs.length*10)),pairs};
}
module.exports={groupSummary};
