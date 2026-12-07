const football={
  season:{year:2026,displayName:'2026',startDate:'2026-08-06T07:00Z',endDate:'2027-02-16T07:59Z',type:{type:2}},
  calendar:[
    {label:'Preseason',value:'1',startDate:'2026-08-06T07:00Z',endDate:'2026-09-06T06:59Z'},
    {label:'Regular Season',value:'2',startDate:'2026-09-06T07:00Z',endDate:'2027-01-13T07:59Z'},
    {label:'Postseason',value:'3',startDate:'2027-01-13T08:00Z',endDate:'2027-02-16T07:59Z'},
    {label:'Off Season',value:'4',startDate:'2027-02-16T08:00Z',endDate:'2027-08-01T06:59Z'}
  ]
};
const basketball={
  season:{year:2027,displayName:'2026-27',startDate:'2026-07-13T07:00Z',endDate:'2027-04-07T06:59Z',type:{type:2}},
  calendar:['2026-11-02T08:00Z','2027-03-07T08:00Z']
};
const article=(headline,description,type='Story',href='https://www.espn.com/story')=>({
  headline,description,type,published:'2026-12-01T01:00Z',links:{web:{href}}
});
const news={articles:[
  article('Trade completed <b>today</b>','Terms announced'),
  article('New coach named','Athletic director announces hire'),
  article('Top prospects','Mock draft published'),
  article('Roster outlook','Transfer portal opens'),
  article('Game recap','','Recap'),
  article('Highlights','','Media'),
  article('Invalid source','','Story','javascript:alert(1)')
]};
const transaction=(date,description,id,displayName)=>({date,description,team:{id,displayName}});
const transactions={pageCount:2,transactions:[
  transaction('2026-12-01T08:00Z','Waived F Example','22','Example Team'),
  transaction('2026-12-03T08:00Z','Signed G Sample <img>','23','Sample Team')
]};
const moreTransactions={pageCount:2,transactions:[
  transaction('2026-11-29T08:00Z','Traded G Sample','23','Sample Team')
]};
module.exports={football,basketball,news,transactions,moreTransactions};
