// Fields: key, label, input type or options, optional, initial value
const date=(k='log_date')=>[k,'التاريخ','date',false,'today']
const notes=['notes','ملاحظات','textarea',true]
const title=['title','العنوان']
const currency=['currency','العملة','currency',false,'EUR']
const amount=['amount','المبلغ','money']
const category=['category','الفئة','text',false,'عام']
const name=['name','الاسم']
export const sections={
 tasks:['المهام','list-checks',{
  tasks:['مهمة',title,date('due_date'),['due_time','الوقت','time',true],['priority','الأولوية',{medium:'متوسطة',high:'عالية',urgent:'عاجلة',low:'منخفضة'}],category,['description','التفاصيل','textarea',true]]
 }],
 habits:['العادات','repeat-2',{
  habits:['عادة',name,['category','المجموعة',{physical:'جسدية',mental:'ذهنية',personal:'شخصية'}],['reminder_time','وقت العادة','time',true]],
  habit_logs:['سجل عادة',['habit_id','العادة','@habits'],date(),['completed_count','عدد المرات','positive',false,1],notes]
 }],
 workouts:['التمارين','dumbbell',{
  workouts:['تدريب',title,date('workout_date'),['start_time','الوقت','time',true],['workout_type','النوع','text',false,'Gym'],['duration_minutes','الدقائق','int',true],['calories_burned','السعرات','int',true],notes],
  workout_exercises:['تمرين',['workout_id','التدريب','@workouts'],['exercise_name','اسم التمرين'],['sets','المجموعات','positive',true],['reps','التكرارات','positive',true],['weight_kg','الوزن (كغم)','decimal',true],notes],
  weight_logs:['قياس الوزن',['weight_kg','الوزن (كغم)','money'],date(),notes]
 }],
 finances:['المالية','wallet',{
  finances:['حركة مالية',title,['transaction_type','نوع الحركة',{expense:'مصروف',income:'دخل'}],amount,currency,category,date('transaction_date'),notes],
  budgets:['ميزانية',category,amount,currency,['budget_month','الشهر','month',false,'month']]
 }],
 study:['الدراسة','book-open',{
  study_subjects:['مادة',name,['subject_code','رمز المادة','text',true],['exam_date','موعد الامتحان','datetime-local',true],['target_hours','الساعات المستهدفة','decimal',false,0],notes],
  study_sessions:['جلسة دراسة',['subject_id','المادة','@study_subjects'],title,date('session_date'),['duration_minutes','الدقائق','positive'],notes]
 }],
 rewards:['المكافآت','gift',{
  rewards:['مكافأة',title,['points_required','النقاط المطلوبة','positive',false,50],['description','التفاصيل','textarea',true]],
  points_history:['سجل النقاط'],reward_redemptions:['سجل الاستبدال']
 }],
 goals:['أهداف السنة','target',{
  yearly_goals:['هدف',title,['goal_year','السنة','positive',false,new Date().getFullYear()],['goal_position','ترتيب الهدف',{1:'الأول',2:'الثاني',3:'الثالث'}],['progress','نسبة التقدم','percent',false,0],['deadline','الموعد','date',true]],
  goal_subtasks:['خطوة',['goal_id','الهدف','@yearly_goals'],title]
 }]
}
export const tables=Object.assign({},...Object.values(sections).map(x=>x[2]))

