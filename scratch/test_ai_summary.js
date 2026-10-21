// scratch/test_ai_summary.js
import { generateMeetingAiSummary } from '../backend/src/controllers/meetingController.js';
import Meeting, { inMemoryMeetings } from '../backend/src/models/Meeting.js';

async function testSummary() {
  console.log('Testing generateMeetingAiSummary with fallback analysis...');

  // Setup mock meeting in memory
  const testMeeting = {
    _id: 'test_meeting_summary_1',
    meetingId: 'meet-sum-123',
    title: 'Product Strategy & Launch Sync',
    transcripts: [
      { speaker: 'Vicky Bhelave', text: 'Hey team, let us review the live meeting deployment today.' },
      { speaker: 'Alice Lead', text: 'The WebRTC grid and real-time floating reactions are fully tested and approved.' },
      { speaker: 'Bob Dev', text: 'Will we need to update the PDF export when meetings end?' },
      { speaker: 'Vicky Bhelave', text: 'Yes, we decided to automatically download the full conversation PDF upon meeting conclusion.' },
    ],
  };

  inMemoryMeetings.push(testMeeting);

  const req = {
    params: { id: 'meet-sum-123' },
    body: { transcriptText: testMeeting.transcripts.map(t => `${t.speaker}: ${t.text}`).join('\n') },
  };

  let responseData = null;
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    },
  };

  await generateMeetingAiSummary(req, res);

  console.log('Response Status:', res.statusCode || 200);
  console.log('Response Data Success:', responseData?.success);
  console.log('Summary:', responseData?.data?.aiSummary?.summary);
  console.log('Key Points:', responseData?.data?.aiSummary?.keyPoints);
  console.log('Decisions:', responseData?.data?.aiSummary?.decisions);
  console.log('Action Items:', responseData?.data?.aiSummary?.actionItems);
  console.log('Questions:', responseData?.data?.aiSummary?.questions);

  if (responseData?.success && responseData?.data?.aiSummary?.summary) {
    console.log('\n✓ [PASS] AI Summary generated and returned successfully!');
  } else {
    console.error('FAILED:', responseData);
    process.exit(1);
  }
}

testSummary().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
