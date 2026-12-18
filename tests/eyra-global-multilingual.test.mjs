import test from 'node:test';
import assert from 'node:assert/strict';
import { eyraResponseLanguageInstruction } from '../server/eyra-language-policy.mjs';
import { routeEyraTools } from '../server/eyra-tool-routing.mjs';
import { PROJECT_TOOLS } from '../server/eyra-tool-registry.mjs';

const cases = [
 ['fr','Montre mes projets'], ['de','Zeige meine Aufgaben'], ['es','Muestra mis notas'],
 ['it','Mostra i miei progetti'], ['pt','Mostre minhas tarefas'], ['nl','Toon mijn projecten'],
 ['sv','Visa mina uppgifter'], ['no','Vis mine oppgaver'], ['da','Vis mine opgaver'],
 ['fi','Näytä tehtäväni'], ['pl','Pokaż moje zadania'], ['cs','Ukaž moje úkoly'],
 ['ro','Arată proiectele mele'], ['bg','Покажи моите задачи'], ['uk','Покажи мої завдання'],
 ['ru','Покажи мои задачи'], ['tr','Görevlerimi göster'], ['ar','اعرض مهامي'],
 ['he','הצג את המשימות שלי'], ['fa','وظایف من را نشان بده'], ['hi','मेरे कार्य दिखाओ'],
 ['bn','আমার কাজগুলো দেখাও'], ['ur','میرے کام دکھائیں'], ['zh','显示我的任务'],
 ['ja','私のタスクを表示して'], ['ko','내 작업을 보여 줘'], ['th','แสดงงานของฉัน'],
 ['vi','Hiển thị nhiệm vụ của tôi'], ['id','Tampilkan tugas saya'], ['ms','Tunjukkan tugas saya'],
 ['sw','Onyesha kazi zangu'],
];
for (const [language, prompt] of cases) {
 test(language + ': non-English request retains provider language choice and cannot expose writes', () => {
   assert.equal(eyraResponseLanguageInstruction(prompt), '');
   const tools = routeEyraTools(prompt, PROJECT_TOOLS).tools;
   assert.ok(tools.every(tool => !['project.create','library.save_paper'].includes(tool.name)));
 });
}
test('invalid current turn and preview fallback cannot expose any tools', () => {
 assert.deepEqual(routeEyraTools('', PROJECT_TOOLS).tools, []);
 assert.deepEqual(routeEyraTools('unclear', PROJECT_TOOLS, { preview: true }).tools, []);
});
test('Greeklish workspace and clinical vocabulary retain canonical routing', () => {
 assert.ok(routeEyraTools('Deikse mou ta mathimata', PROJECT_TOOLS).intents.includes('learning'));
 assert.ok(routeEyraTools('Βρες κλινικές δοκιμές', PROJECT_TOOLS).intents.includes('papers'));
});
