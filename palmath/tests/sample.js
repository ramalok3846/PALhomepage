const fs=require('fs'),path=require('path');const dir=path.join(__dirname,'../public/js');
['core','figures','engine','curriculum'].concat(fs.readdirSync(dir).filter(f=>/^topics-.*\.js$/.test(f)).map(f=>f.replace('.js',''))).forEach(f=>require(path.join(dir,f+'.js')));
const [level,grade,sem,chap,n,fmt]=process.argv.slice(2);
const qs=PAL.engine.generate({level,grade:+grade,semester:+sem,chapter:chap},{seed:'s'+Math.random(),count:+n||6,fmt:fmt||'mixed',strict:true});
qs.forEach(q=>{console.log(`[${q.diff}] ${q.stem}${q.figure?'  <fig>':''}`);if(q.choices)console.log('   '+q.choices.map((c,i)=>(i===q.correct||(q.correctSet||[]).includes(i)?'*':' ')+c).join(' | '));else console.log('   → '+q.answerText);console.log('   해설: '+q.solution.join(' / '))});
