const fs = require('fs');

const dummyReport = {
  rootUrl: "https://example.com",
  crawledAt: Date.now(),
  totalPages: 10,
  overallScore: 85,
  techScore: 90,
  onPageScore: 80,
  perfScore: 85,
  issuesSummary: { high: 0, medium: 2, low: 5 },
  insights: ["Insight 1", "Insight 2"],
  priorityFixes: {
    critical: [],
    quickWins: [{ type: "Missing H1", count: 2, recommendation: "Add H1", exampleUrls: ["https://example.com"] }]
  },
  siteWideIssues: {
    duplicateContent: [],
    duplicateTitles: [],
    brokenLinks: [],
    orphanPages: [],
    multipleH1s: [],
    thinContentPages: []
  },
  pages: [
    {
      url: "https://example.com",
      seoScore: 70,
      wordCount: 500,
      statusCode: 200,
      fcp: 1200,
      issues: [
        { severity: "medium", type: "Missing Meta Description", explanation: "Add a description" }
      ]
    }
  ]
};

async function test() {
  const res = await fetch('http://localhost:3000/api/pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dummyReport)
  });
  
  if (!res.ok) {
    const text = await res.text();
    console.error("Failed:", res.status, text);
  } else {
    const buffer = await res.arrayBuffer();
    fs.writeFileSync('test_output.pdf', Buffer.from(buffer));
    console.log("Success! PDF saved to test_output.pdf. Length:", buffer.byteLength);
  }
}

test();
