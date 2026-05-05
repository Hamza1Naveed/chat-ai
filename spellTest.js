const pattern = /^(?:spell|how(?:\s+do(?:\s+you|\s+i)?|\s+to|\s+would\s+you)?\s+spell|what is the spelling of|spell the number|spell the word for|spell)\s*(.*)$/i;
const tests = ['how to spell 8', 'how do i spell 8', 'spell 8', 'how do you spell 8', 'how would you spell 8', 'what is the spelling of 8'];
for (const test of tests) {
  const lower = test.toLowerCase().trim();
  const target = lower
    .replace(/^(?:please\s+)?(?:how(?:\s+do(?:\s+you|\s+i)?|\s+to|\s+would\s+you)?\s+spell|what is the spelling of|spell the number|spell the word for|spell)\s*/i, '')
    .replace(/[?\.]*$/, '')
    .trim();
  console.log(test, '=>', target, 'digitMatch', !!target.match(/^\d+$/), 'wordNumMatch', !!target.match(/^(?:the word for\s+)?(\d+)$/i));
}
