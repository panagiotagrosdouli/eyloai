// Calendar-day counts for loaded records only. No data fetching, writes or scheduling.
export function calendarDayIndex(value) {
  if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time=Date.parse(value+'T00:00:00Z');
  if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==value)return null;
  return time/86400000;
}
function requireDay(today) {
  const day=calendarDayIndex(today);
  if(day===null)throw new Error('Invalid calendar reference date.');
  return day;
}
export function summarizeTaskWorkload(items,today) {
  const day=requireDay(today);
  if(!Array.isArray(items)||items.length>2000)throw new Error('Unsupported loaded task collection.');
  const result={overdue:0,today:0,nextSeven:0,later:0,undated:0,invalid:0,completed:0,upcomingExams:0};
  const ids=new Set();
  for(const item of items){
    if(typeof item?.id!=='string'||!item.id||ids.has(item.id)||!['todo','in_progress','done'].includes(item.status))throw new Error('Ambiguous task records.');
    ids.add(item.id);
    if(item.status==='done'){result.completed++;continue;}
    const due=calendarDayIndex(item.due_date);
    if(item.due_date==null||item.due_date===''){result.undated++;continue;}
    if(due===null){result.invalid++;continue;}
    const days=due-day;
    if(item.kind==='exam'&&days>=0)result.upcomingExams++;
    if(days<0)result.overdue++;
    else if(days===0)result.today++;
    else if(days<=7)result.nextSeven++;
    else result.later++;
  }
  return result;
}
export function summarizeFlashcardWorkload(decks,today) {
  const day=requireDay(today);
  if(!Array.isArray(decks)||decks.length>2000)throw new Error('Unsupported loaded deck collection.');
  const result={unscheduled:0,overdue:0,today:0,nextSeven:0,later:0,invalid:0};
  const deckIds=new Set();
  for(const deck of decks){
    if(typeof deck?.id!=='string'||!deck.id||deckIds.has(deck.id)||!Array.isArray(deck.cards)||deck.cards.length>500)throw new Error('Ambiguous deck records.');
    deckIds.add(deck.id);
    const cardIds=new Set();
    for(const card of deck.cards){
      if(typeof card?.id!=='string'||!card.id||cardIds.has(card.id.toLowerCase()))throw new Error('Ambiguous card records.');
      cardIds.add(card.id.toLowerCase());
      if(card.due_date==null||card.due_date===''){result.unscheduled++;continue;}
      const due=calendarDayIndex(card.due_date);
      if(due===null){result.invalid++;continue;}
      const days=due-day;
      if(days<0)result.overdue++;
      else if(days===0)result.today++;
      else if(days<=7)result.nextSeven++;
      else result.later++;
    }
  }
  return result;
}
