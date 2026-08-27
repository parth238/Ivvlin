import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = '/Users/harshitdivekar/ivvlyn';
const parserPath = path.join(root, 'ivvlyn-dashboard/scripts/parse-enhanced-reply-minimal.js');
let parserCode = fs.readFileSync(parserPath, 'utf8');

async function executeParser(inputJson, extraContext = {}) {
  const context = {
    $input: {
      first: () => ({ json: inputJson }),
      all: () => [{ json: inputJson }],
    },
    $json: inputJson,
    $: (name) => {
      if (extraContext.$lookup && extraContext.$lookup[name]) {
        return extraContext.$lookup[name];
      }
      return { first: () => ({ json: {} }), all: () => [] };
    },
    $env: {
      SSP_GENERAL_SALES_PHONE: '9644324000',
      SSP_CLIENT_ID: '370d4053-be24-4368-8f8b-68d8d9da4b03',
      SUPABASE_URL: 'https://lljcjhustpnrnozrlazd.supabase.co',
      MESSAGING_PROVIDER: 'interakt',
      INTERAKT_API_KEY: 'test-key',
    },
    Date,
    encodeURIComponent,
    JSON,
    String,
    Array,
    RegExp,
    Set,
    Map,
    Error,
    Number,
    Boolean,
    parseInt,
    parseFloat,
    Math,
    ...extraContext,
  };

  const wrapped = `(async function() {\n${parserCode}\n})()`;
  const res = await vm.runInNewContext(wrapped, context, { timeout: 3000 });
  return res[0]?.json?.reply_text || '';
}

async function runAllTests() {
  console.log('=== RUNNING CONVERSATIONAL SCENARIO TESTS ===\n');

  // 0. Bare Greeting on existing lead without project
  {
    const reply = await executeParser({
      content: [{ type: 'text', text: 'Marina dekhne ke liye interested ho?' }],
    }, {
      $lookup: {
        'Enrich Reply Salesperson': {
          first: () => ({
            json: {
              name: 'Harshit Divekar',
              phone: '916265447844',
              message_body: 'hii',
              primary_project_name: '',
              stage: 'contacted',
            }
          })
        },
        'Format Thread for Claude': {
          first: () => ({
            json: {
              thread_transcript: 'Customer: hii',
              thread_message_count: 1,
            }
          })
        }
      }
    });

    console.log('[Test 0] Bare Greeting on Existing Lead:');
    console.log(reply);
    assert.match(reply, /Hi Harshit!/);
    assert.match(reply, /Main Vaani hoon, Sarthak Singapore Group se/);
    assert.match(reply, /Investment ya Residential\?/);
    assert.match(reply, /approximate budget kya hai\?/);
    assert.doesNotMatch(reply, /Marina dekhne ke liye/i);
    console.log('✓ Bare greeting scenario passed\n');
  }

  // 1. Commercial Intent (Focusing on flagship Singapore One Street)
  {
    const reply = await executeParser({
      content: [{ type: 'text', text: 'Some draft reply' }],
    }, {
      $lookup: {
        'Enrich Reply Salesperson': {
          first: () => ({
            json: {
              name: 'Harshit Divekar',
              phone: '916265447844',
              message_body: 'commercial me kuch batao jo overall sab me acha ho rental captial self use',
              primary_project_name: '',
            }
          })
        },
        'Format Thread for Claude': {
          first: () => ({
            json: {
              thread_transcript: 'Customer: hey\nVaani: Hi Harshit! Main Vaani hoon...\nCustomer: commercial me kuch batao jo overall sab me acha ho rental captial self use',
              thread_message_count: 2,
            }
          })
        }
      }
    });

    console.log('[Test 1] Commercial Query (with rental/capital/self use):');
    console.log(reply);
    assert.match(reply, /Singapore One Street/i);
    assert.doesNotMatch(reply, /Grand Virasat/i);
    assert.doesNotMatch(reply, /📍/); // No unprompted map / site visit bundle
    assert.doesNotMatch(reply, /• 1\)/);
    console.log('✓ Commercial scenario passed\n');
  }

  // 2. Residential Intent
  {
    const reply = await executeParser({
      content: [{ type: 'text', text: 'Some draft reply' }],
    }, {
      $lookup: {
        'Enrich Reply Salesperson': {
          first: () => ({
            json: {
              name: 'Harshit Divekar',
              phone: '916265447844',
              message_body: 'residential flat dekh raha hoon',
              primary_project_name: '',
            }
          })
        },
        'Format Thread for Claude': {
          first: () => ({
            json: {
              thread_transcript: 'Customer: hey\nVaani: Hi Harshit! Main Vaani hoon...\nCustomer: residential flat dekh raha hoon',
              thread_message_count: 2,
            }
          })
        }
      }
    });

    console.log('[Test 2] Residential Query:');
    console.log(reply);
    assert.match(reply, /Singapore Marina/i);
    assert.match(reply, /Singapore Miracle/i);
    console.log('✓ Residential scenario passed\n');
  }

  // 3. Plotted Township Intent
  {
    const reply = await executeParser({
      content: [{ type: 'text', text: 'Some draft reply' }],
    }, {
      $lookup: {
        'Enrich Reply Salesperson': {
          first: () => ({
            json: {
              name: 'Harshit Divekar',
              phone: '916265447844',
              message_body: 'plot dekh raha hoon indore mein',
              primary_project_name: '',
            }
          })
        },
        'Format Thread for Claude': {
          first: () => ({
            json: {
              thread_transcript: 'Customer: hey\nVaani: Hi Harshit! Main Vaani hoon...\nCustomer: plot dekh raha hoon indore mein',
              thread_message_count: 2,
            }
          })
        }
      }
    });

    console.log('[Test 3] Plotted Query:');
    console.log(reply);
    assert.match(reply, /The Grand Virasat/i);
    assert.match(reply, /The Grand Riyasat/i);
    console.log('✓ Plotted scenario passed\n');
  }

  // 4. General Investment Intent
  {
    const reply = await executeParser({
      content: [{ type: 'text', text: 'Some draft reply' }],
    }, {
      $lookup: {
        'Enrich Reply Salesperson': {
          first: () => ({
            json: {
              name: 'Harshit Divekar',
              phone: '916265447844',
              message_body: 'investment ke liye best option kya hai',
              primary_project_name: '',
            }
          })
        },
        'Format Thread for Claude': {
          first: () => ({
            json: {
              thread_transcript: 'Customer: hey\nVaani: Hi Harshit! Main Vaani hoon...\nCustomer: investment ke liye best option kya hai',
              thread_message_count: 2,
            }
          })
        }
      }
    });

    console.log('[Test 4] General Investment Query:');
    console.log(reply);
    assert.match(reply, /Singapore One Street/i);
    assert.match(reply, /Singapore Miracle/i);
    assert.match(reply, /Grand Virasat/i);
    console.log('✓ General Investment scenario passed\n');
  }

  // 5. Price Ask Intent
  {
    const reply = await executeParser({
      content: [{ type: 'text', text: 'Singapore One Street price is 50 lakh' }],
    }, {
      $lookup: {
        'Enrich Reply Salesperson': {
          first: () => ({
            json: {
              name: 'Harshit Divekar',
              phone: '916265447844',
              message_body: 'One street mein shop ka price kya hai?',
              primary_project_name: 'Singapore One Street',
            }
          })
        },
        'Format Thread for Claude': {
          first: () => ({
            json: {
              thread_transcript: 'Customer: One street mein shop ka price kya hai?',
              thread_message_count: 1,
            }
          })
        }
      }
    });

    console.log('[Test 5] Price Query:');
    console.log(reply);
    assert.doesNotMatch(reply, /\b50\s*lakh\b/i);
    assert.match(reply, /pricing|price|availability|options/i);
    console.log('✓ Price scenario passed\n');
  }

  // 6. Site Visit Intent
  {
    const reply = await executeParser({
      content: [{ type: 'text', text: 'Site visit confirmed for Sunday 4 PM' }],
    }, {
      $lookup: {
        'Enrich Reply Salesperson': {
          first: () => ({
            json: {
              name: 'Harshit Divekar',
              phone: '916265447844',
              message_body: 'Sunday ko 4 baje site visit plan karte hain',
              primary_project_name: 'Singapore One Street',
            }
          })
        },
        'Format Thread for Claude': {
          first: () => ({
            json: {
              thread_transcript: 'Vaani: Aap site visit weekend prefer karenge?\nCustomer: Sunday ko 4 baje site visit plan karte hain',
              thread_message_count: 2,
            }
          })
        }
      }
    });

    console.log('[Test 6] Site Visit Query:');
    console.log(reply);
    assert.match(reply, /visit|Sunday|LIG Square|One Street/i);
    assert.match(reply, /📍/); // Site visit bundle attached because customer requested visit
    console.log('✓ Site visit scenario passed\n');
  }

  console.log('ALL CONVERSATIONAL SCENARIOS PASSED!\n');
}

runAllTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
