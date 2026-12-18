const {test} = require('node:test');
const assert = require('node:assert/strict');
const {derive, efficiency, playerProfile, cell, rawPlays} = require('../player-breakdown.js');
const athlete = {id:'1',displayName:'Alex Smith',shortName:'A. Smith',firstName:'Alex',lastName:'Smith'};
const other = {id:'2',displayName:'Chris Jones',shortName:'C. Jones'};
const profile = {athlete,roster:[athlete,other]};
let nextId=0;
function play(period,text,athletes=[],extra={}) {
  return {id:String(++nextId),period:{number:period},clock:{displayValue:'2:14'},text,participants:athletes.map(athlete=>({athlete})),...extra};
}
const basketball = [
  play(1,'Alex Smith makes 3-point jumper (Chris Jones assists)',[athlete,other],{scoringPlay:true,awayScore:3,homeScore:0}),
  play(1,'Alex Smith misses 2-point shot',[athlete]),
  play(1,'Alex Smith defensive rebound',[athlete]),
  play(2,'Chris Jones makes layup (Alex Smith assists)',[other,athlete]),
  play(2,'Chris Jones bad pass (Alex Smith steals)',[other,athlete]),
  play(2,'Alex Smith makes free throw 1 of 2',[athlete]),
  play(2,'Alex Smith misses free throw 2 of 2',[athlete]),
  play(3,'Alex Smith blocks Chris Jones\'s 2-point shot',[athlete,other]),
  play(3,'Alex Smith bad pass (Chris Jones steals)',[athlete,other]),
  play(3,'Foul on Alex Smith.',[],{type:{text:'Personal Foul'}}),
  play(4,'Alex Smith makes layup',[athlete]),
  play(4,'Alex Smith misses 3-point jumper',[athlete]),
  play(5,'Alex Smith offensive rebound',[athlete]),
  play(6,'Chris Jones makes jumper',[other]),
];
const bballOptions={sport:'basketball'};
test('NBA aggregates distinct primary and secondary actions, overtime, and log metadata',()=>{
  const result=derive({plays:basketball},profile,bballOptions);
  assert.equal(result.available,true);
  assert.deepEqual(result.rows.map(r=>r.label),['Q1','Q2','Q3','Q4','OT','2OT']);
  assert.deepEqual(result.total,{FGA:4,FGM:2,PTS:6,'3PA':2,'3PM':1,REB:2,AST:1,STL:1,FTA:2,FTM:1,BLK:1,TO:1,PF:1});
  assert.equal(result.rows[1].stats.PTS,1);
  assert.equal(result.log.length,13);
  assert.deepEqual(result.log.at(-1),{period:1,label:'Q1',clock:'2:14',away:3,home:0,scoring:true,text:basketball[0].text});
  assert.equal(cell(result.total,['FG','FGM','FGA']),'2-4');
});
test('NCAAB uses halves and overtime, including a blocked shooter attempt',()=>{
  const result=derive({plays:[play(1,"Chris Jones blocks Alex Smith's 3-point shot",[other,athlete]),play(2,'A. Smith makes layup'),play(3,'Alex Smith makes free throw') ]},profile,{...bballOptions,halves:true});
  assert.deepEqual(result.rows.map(r=>r.label),['H1','H2','OT']);
  assert.deepEqual(result.total,{FGA:2,'3PA':1,FGM:1,PTS:3,FTA:1,FTM:1});
});
test('name matching is bounded, rejects ambiguous initials and conflicting participant IDs',()=>{
  const ambiguous={id:'3',displayName:'Aaron Smith',shortName:'A. Smith'};
  const plays=[play(1,'A. Smith makes layup'),play(1,'Alex Smithson makes layup'),play(1,'Alex Smith makes layup',[{id:'4',displayName:'Alex Smith'}]),play(1,'Alex Smith makes layup',[athlete])];
  const result=derive({plays}, {...profile,roster:[...profile.roster,ambiguous]},bballOptions);
  assert.equal(result.log.length,1);
  assert.equal(result.total.PTS,2);
});
function group(name,stats){return {name,stats:Object.entries(stats).map(([label,value])=>({label,value}))};}
test('basketball efficiency uses full box score including correct eFG, TS and point shares',()=>{
  const result=efficiency([group('',{PTS:'25',FG:'9-18','3PT':'3-8',FT:'4-5'})],'basketball');
  assert.deepEqual(result.rates,[{label:'FG%',value:'50.0%'},{label:'3P%',value:'37.5%'},{label:'FT%',value:'80.0%'},{label:'eFG%',value:'58.3%'},{label:'TS%',value:'61.9%'}]);
  assert.deepEqual(result.splits,[{label:'2PT',value:12,percent:48},{label:'3PT',value:9,percent:36},{label:'FT',value:4,percent:16}]);
  const unavailable=['FG%','3P%','FT%','eFG%','TS%'].map(label=>({label,value:'—'}));
  assert.deepEqual(efficiency([group('',{PTS:0,FG:'0-0','3PT':'0-0',FT:'0-0'})],'basketball').rates,unavailable);
  assert.deepEqual(efficiency([group('',{PTS:25,FG:'—'})],'basketball'),{rates:unavailable,splits:[]});
});
test('football handles drives, passing, rushing, receiving, negative yards, and no-play penalties',()=>{
  const p1=play(1,'A.Smith pass short right to C.Jones for 12 yards');
  const p2=play(1,'A.Smith pass incomplete intended for C.Jones');
  const p3=play(2,'A.Smith pass intercepted by C.Jones');
  const p4=play(2,'A.Smith left end for -3 yards',[]);
  const p5=play(3,'Alex Smith run for 5 yds for a TD',[],{scoringPlay:true});
  const p6=play(4,'Chris Jones pass complete to Alex Smith for 10 yds for a TD',[],{scoringPlay:true});
  const p7=play(4,'A.Smith pass complete to C.Jones for 40 yards. PENALTY, No Play');
  const p8=play(5,'Alex Smith 20 Yd pass from Chris Jones (kick)',[],{type:{text:'Passing Touchdown'},scoringPlay:true});
  const summary={plays:[p1],drives:{previous:[{plays:[p1,p2,p3,p4,p5,p6,p7]}],current:{plays:[p8]}}};
  assert.equal(rawPlays(summary).length,8);
  const result=derive(summary,profile,{sport:'football'});
  assert.deepEqual(result.total,{ATT:3,CMP:1,PASS_YDS:12,INT:1,CAR:2,RUSH_YDS:2,RUSH_TD:1,REC:2,REC_YDS:30,REC_TD:2});
  assert.equal(result.log.length,8);
  assert.equal(result.rows.at(-1).label,'OT');
});
test('football uses activity-specific efficiency and omits zero-attempt rates',()=>{
  assert.deepEqual(efficiency([group('passing',{'C/ATT':'5/8',YDS:120,TD:2}),group('rushing',{CAR:4,YDS:20,TD:1}),group('receiving',{REC:2,YDS:30,TD:0})],'football'),{
    rates:[{label:'COMP%',value:'62.5%'},{label:'YDS/ATT',value:'15.0'},{label:'YDS/CAR',value:'5.0'},{label:'YDS/REC',value:'15.0'},{label:'Total yards',value:'170'}],
    splits:[{label:'Passing TD',value:2},{label:'Rushing TD',value:1},{label:'Receiving TD',value:0}]
  });
  assert.deepEqual(efficiency([group('rushing',{CAR:0,YDS:0,TD:0})],'football'),{rates:[],splits:[]});
});
test('defense and kicking use identifiable actions; missing yards remain unknown',()=>{
  const plays=[play(1,'Chris Jones sacked by Alex Smith for -5 yards'),play(1,'Chris Jones intercepted by Alex Smith at the 40'),play(2,'Alex Smith 35 Yd Field Goal GOOD'),play(3,'Alex Smith run',[],{type:{text:'Rush'}})];
  const result=derive({plays},profile,{sport:'football'});
  assert.equal(result.total.SACK,1); assert.equal(result.total.DEF_INT,1);
  assert.equal(result.total.FGM,1); assert.equal(result.total.FGA,1);
  assert.equal(cell(result.total,['YDS','RUSH_YDS']),'—');
});
test('profile preserves every category and missing feed never creates a period total',()=>{
  const summary={boxscore:{players:[{team:{id:'10',abbreviation:'ABC'},statistics:[{name:'passing',labels:['C/ATT','YDS'],athletes:[{athlete,stats:['2/3','42']}]},{name:'rushing',labels:['CAR','YDS'],athletes:[{athlete,stats:['1','4']}]}]}]}};
  const found=playerProfile(summary,'10','1');
  assert.equal(found.groups.length,2);
  assert.deepEqual(found.groups[1].stats,[{label:'CAR',value:'1'},{label:'YDS',value:'4'}]);
  for(const input of [summary,{...summary,plays:[]},{...summary,plays:[play(1,'End of quarter')]}]){
    const result=derive(input,found,{sport:'football'});
    assert.equal(result.available,false); assert.deepEqual(result.total,{}); assert.deepEqual(result.log,[]);
  }
  assert.equal(playerProfile(summary,'10','99'),null);
});
test('explicit participant roles attribute actions when descriptions omit player names',()=>{
  const shot=play(1,'Three point jump shot',[],{scoringPlay:true,scoreValue:3,participants:[{athlete,type:'shooter'},{athlete:other,type:'assist'}]});
  assert.equal(derive({plays:[shot]},profile,bballOptions).total.PTS,3);
  assert.deepEqual(derive({plays:[shot]},{athlete:other,roster:profile.roster},bballOptions).total,{AST:1});
  const completed=play(1,'Pass complete for 11 yards',[],{participants:[{athlete,type:'passer'},{athlete:other,type:'receiver'}]});
  assert.deepEqual(derive({plays:[completed]},profile,{sport:'football'}).total,{ATT:1,CMP:1,PASS_YDS:11});
  assert.deepEqual(derive({plays:[completed]},{athlete:other,roster:profile.roster},{sport:'football'}).total,{REC:1,REC_YDS:11});
});
test('drive duplicates retain participant fields, and football recognizes abbreviated defenders and explicit losses',()=>{
  const duplicate=play(1,'Pass complete for 9 yards',[],{participants:[{athlete,type:'passer'}]});
  const summary={plays:[duplicate],drives:{current:{plays:[{...duplicate,participants:[]},play(1,'A.Smith rushed for a loss of 2 yards'),play(2,'C.Jones sacked by A.Smith for -8 yards'),play(2,'C.Jones pass intercepted by A.Smith at the 35')]}}};
  assert.deepEqual(derive(summary,profile,{sport:'football'}).total,{ATT:1,CMP:1,PASS_YDS:9,CAR:1,RUSH_YDS:-2,SACK:1,DEF_INT:1});
});
test('football distinguishes pass touchdowns from receivers, text-only tackles, and punts',()=>{
  const plays=[play(1,'A.Smith pass complete to C.Jones for 15 yds for a TD',[],{scoringPlay:true}),play(2,'C.Jones left end for 7 yards (A.Smith)'),play(2,'A.Smith punts 45 yards to the 10'),play(3,'C.Jones pass incomplete (A.Smith)')];
  const result=derive({plays},profile,{sport:'football'});
  assert.deepEqual(result.total,{ATT:1,CMP:1,PASS_YDS:15,PASS_TD:1,TACK:1,PUNT:1,PUNT_YDS:45});
  assert.deepEqual(derive({plays:[plays[0]]},{athlete:other,roster:profile.roster},{sport:'football'}).total,{REC:1,REC_YDS:15,REC_TD:1});
});
