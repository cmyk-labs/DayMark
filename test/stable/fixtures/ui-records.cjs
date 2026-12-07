'use strict';
// Explicit synthetic records, not a copy of personal business data.
// Retains rich/scroll regression requirements: long content, four numbered items,
// editable marker text, and a four-row project merge. Each call returns fresh data.
module.exports=function uiRecords(){
 const project='合成测试项目';
 const records=Array.from({length:19},(_,index)=>{
  const day=String(index+1).padStart(2,'0'),date='2026-11-'+day;
  const work=index===18?
   '1. 模块边界补充验证：10 项断言通过；此句仅为合成编辑标记，不是真实结果。\n2. 合成方案核对：检查编号、标题和正文的完整保留。\n3. 合成排版检查：核对长内容的展示、编辑和撤销。\n4. 整理阶段归档：此项仅用于固定导出断言，不是真实工作记录。':
   `1. 合成事项${day}：这是一条固定测试记录，用于验证界面排版及滚动定位。\n2. 合成结果：保留文字、编号与标题格式，不依赖任何私人数据目录。\n3. 合成复核：验证编辑、取消、撤销以及导出后的内容。\n4. 合成说明：所有日期及内容均由测试明确构造。`;
  return {id:'d:'+date,date,order:0,project,work};
 });
 return {schemaVersion:1,datasetId:'11111111-4444-4444-8888-111111111111',revision:7,commitId:'22222222-4444-4444-8888-222222222222',updatedAt:'2026-11-19T10:30:00.000Z',startDate:'2026-11-01',records,merges:[{id:'33333333-4444-4444-8888-333333333333',col:'project',rowIds:[16,17,18,19].map(d=>'d:2026-11-'+d)}]};
};
