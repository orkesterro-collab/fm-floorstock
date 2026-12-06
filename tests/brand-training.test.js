import test from 'node:test';
import assert from 'node:assert/strict';
import { demo, visible } from '../src/model.js';
import { actOnTraining, berry, initialTraining, taskStatus, trainingAwards, trainingView } from '../src/brand-training.js';

const start = new Date('2026-12-06T09:00:00Z');
function fixture() {
  const directory = demo(), data = initialTraining(start);
  const [boss, alex, lena, second] = directory.people;
  const manager = {id:berry.manager, role:'brandManager', name:'Менеджер Berry Alloc'};
  return { directory, data, boss, alex, lena, second, manager,
    act:(user,action,at=start) => actOnTraining(data,user,directory,action,at),
    view:(user,day='2026-12-06') => trainingView(data,user,directory,day) };
}
test('brand permissions come from the shop, exclude invitations and never expose commercial data to its manager', () => {
  const {directory,manager,alex,view,act} = fixture();
  assert.equal(view(alex).lessons.length,3);
  assert.equal(view(manager).recipients.length,4);
  assert.equal(visible(directory,manager).orders.length,0);
  assert.equal(visible(directory,manager).stock.length,0);
  assert.equal(view({id:'fake',role:'brandManager'}),null);
  directory.people.push({...alex,id:'invited',pending:true});
  assert.equal(view(directory.people.at(-1)),null);
  directory.shops[0].utFolderIds = [];
  assert.equal(view(alex),null);
  assert.equal(view(manager).recipients.length,1);
  assert.throws(() => act(alex,{type:'ack',id:'label-notice'}));
});
test('the quiz is scored for each employee, allows a new attempt and preserves successful completion', () => {
  const {alex,lena,view,act} = fixture();
  const quiz = {type:'quiz',id:'assortment',attempt:'first',answers:[0,2]};
  assert.equal(act(alex,quiz).score,1);
  assert.deepEqual(act(alex,quiz).wrong,[0]);
  assert.equal(view(alex).lessons[0].results[0].tries,1);
  assert.throws(() => act(alex,{...quiz,answers:[1]}));
  assert.equal(act(alex,{...quiz,attempt:'second',answers:[1,2]}).passed,true);
  assert.equal(act(alex,{...quiz,attempt:'third'}).tries,2);
  assert.equal(view(lena).lessons[0].results.length,0);
  assert.equal(view(alex).lessons[0].quiz[0].correct,undefined);
});
test('manager publishes a lesson and file notice to all eligible stores; open and acknowledgement count once per person', () => {
  const {alex,second,manager,act,view,data,directory} = fixture();
  const file = {id:'file-1',name:'памятка.pdf',type:'application/pdf',size:4444};
  const notice = {type:'newNotice',id:'new',title:'Новости',body:'Прикладываем документ',files:[file]};
  assert.throws(() => act(alex,notice));
  act(manager,notice); act(manager,notice);
  assert.equal(view(second).notices[0].files[0].id,file.id);
  assert.equal(view(manager).notices[0].people.filter(p=>p.opened).length,0);
  act(alex,{type:'open',id:'new'}); act(alex,{type:'open',id:'new'});
  act(second,{type:'ack',id:'new'}); act(second,{type:'ack',id:'new'});
  assert.equal(view(manager).notices[0].people.filter(p=>p.opened).length,2);
  assert.equal(view(manager).notices[0].people.filter(p=>p.acknowledged).length,1);
  assert.equal(view(alex).notices[0].people.length,0);
  const lesson = {type:'newLesson',id:'extra',title:'Урок',body:'Описание',quiz:[{text:'Вопрос',options:['А','Б'],correct:1}]};
  assert.throws(() => act(manager,{...lesson,quiz:[]}));
  act(manager,lesson);
  assert.equal(data.lessons.length,4);
  assert.equal(view(alex).lessons.at(-1).results.length,0);
  directory.shops[0].utFolderIds = [];
  assert.equal(view(manager).notices[0].people.filter(person => person.opened).length,2);
});
test('assignments are individual and time-bound; reviews award the submitting employee only once', () => {
  const {alex,boss,lena,second,manager,act,view,data} = fixture();
  const task={type:'newTask',id:'t',shop:alex.shop,title:'Пост',body:'Добавить декор',start:'2026-12-07',end:'2026-12-08',bonus:25};
  const day=new Date('2026-12-08T09:00:00Z');
  act(manager,task);
  assert.throws(() => act(manager,{...task,id:'inv',end:'2026-12-06'}));
  assert.equal(view(alex).tasks.some(t=>t.id==='t'),false);
  assert.equal(view(second,'2026-12-08').tasks.some(t=>t.id==='t'),false);
  const proof = {type:'report',id:'t',token:'r1',files:[{id:'video',name:'пост.mp4',type:'video/mp4',size:3000000}]};
  assert.throws(() => act(alex,proof)); assert.throws(() => act(second,proof,day));
  act(alex,proof,day); act(alex,proof,day);
  assert.throws(() => act(lena,{...proof,token:'competing'},day));
  const review={type:'review',id:'t',report:'r1',decision:'returned',text:'Добавьте артикул'};
  assert.throws(() => act(boss,review,day));
  act(manager,review,day);
  act(alex,{...proof,token:'r2'},day);
  assert.throws(() => act(manager,{...review,decision:'approved'},day));
  const approve={...review,report:'r2',decision:'approved',text:''};
  act(manager,approve,day);act(manager,approve,day);
  assert.equal(taskStatus(data.tasks[0]),'approved');
  assert.equal(data.tasks[0].reports.length,2);
  assert.deepEqual(trainingAwards(data,alex,alex.shop,'2026-12').map(a=>a.points),[25]);
  assert.equal(trainingAwards(data,lena,lena.shop,'2026-12').length,0);
  assert.equal(trainingAwards(data,boss,boss.shop,'2026-12').length,1);
  assert.equal(trainingAwards(data,second,alex.shop,'2026-12').length,0);
});
test('shop questions preserve authors and promised response times across replies and SLA changes', () => {
  const {alex,lena,boss,second,manager,act,view} = fixture();
  const ask={type:'question',id:'q',title:'Образец',text:'Какой артикул?'};
  act(alex,ask);
  assert.equal(view(alex).threads[0].due,'2026-12-07T09:00:00.000Z');
  assert.equal(view(lena).threads.length,0);
  assert.equal(view(boss).threads[0].author,alex.id);
  assert.equal(view(second).threads.length,0);
  const msg={type:'message',id:'q',token:'a',text:'Уточняю'};
  assert.throws(() => act(second,msg));
  assert.throws(() => act(lena,msg));
  act(manager,{type:'sla',id:'settings',hours:4});
  const later=new Date('2026-12-06T14:00:00Z');
  act(alex,msg,later);assert.equal(view(alex).threads[0].due,'2026-12-07T09:00:00.000Z');
  act(manager,{...msg,token:'b'},later);assert.equal(view(alex).threads[0].waiting,false);
  act(alex,{...msg,token:'c'},later);act(alex,{...msg,token:'c'},later);
  assert.equal(view(alex).threads[0].waiting,true);
  assert.equal(view(alex).threads[0].due,'2026-12-06T18:00:00.000Z');
  assert.equal(view(alex).threads[0].messages.length,4);
});
