// Get DOM elements
const codeEditor = document.getElementById('code-editor');
const analyzeBtn = document.getElementById('analyze-btn');
const loadingSpinner = document.getElementById('loading-spinner');
const responsePanel = document.getElementById('response-panel');
const explanationDiv = document.getElementById('explanation');
const correctedCodePre = document.getElementById('corrected-code');
const acceptBtn = document.getElementById('accept-btn');
const successMessage = document.getElementById('success-message');

// Format explanation with rules to split into list points
function formatExplanationText(raw) {
    const text = raw.trim();

    // If already contains lines/bullets, preserve structure
    if (/[-•*]\s+/.test(text) || /\n/.test(text)) {
        const lines = text.split(/\n+/).map(line => line.trim()).filter(Boolean);
        const listItems = lines.flatMap(line => {
            // Remove bullets, numbers, and extra spaces
            const cleaned = line
                .replace(/^[-•*]?\s*/, '') // Remove bullets
                .replace(/^\(\d+\)\s*/, '') // Remove (1), (2), etc.
                .replace(/^\d+\.\s*/, '') // Remove 1., 2., etc.
                .replace(/^\d+\)\s*/, '') // Remove 1), 2), etc.
                .trim();
            return cleaned ? [cleaned] : [];
        });
        if (listItems.length > 1) {
            const ul = document.createElement('ul');
            listItems.forEach(item => {
                const li = document.createElement('li');
                li.textContent = item;
                ul.appendChild(li);
            });
            return ul;
        }
    }

    // Try to split on ordinal numbering like 1., (1), 1)
    const numberedParts = text.split(/(?:\(\d+\)|\d+\.|\d+\))/).map(s => s.trim()).filter(Boolean);
    if (numberedParts.length > 1) {
        const ul = document.createElement('ul');
        numberedParts.forEach(part => {
            const trimmed = part
                .replace(/^[:\-\s]*/g, '') // Remove colons, hyphens, spaces
                .replace(/^\(\d+\)\s*/g, '') // Remove (1), (2), etc.
                .replace(/^\d+\.\s*/g, '') // Remove 1., 2., etc.
                .replace(/^\d+\)\s*/g, '') // Remove 1), 2), etc.
                .trim();
            if (trimmed) {
                const li = document.createElement('li');
                li.textContent = trimmed;
                ul.appendChild(li);
            }
        });
        return ul;
    }

    // Fall back to plain paragraph
    const p = document.createElement('p');
    p.textContent = text;
    return p;
}


// API configuration
const API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const API_KEY = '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';
const MODEL = 'stepfun/step-3.5-flash:free';

// Event listeners
analyzeBtn.addEventListener('click', analyzeCode);

codeEditor.addEventListener('keydown', function(e) {
    // Handle Tab key for indentation
    if (e.key === 'Tab') {
        e.preventDefault();
        const start = this.selectionStart;
        const end = this.selectionEnd;
        this.value = this.value.substring(0, start) + '    ' + this.value.substring(end);
        this.selectionStart = this.selectionEnd = start + 4;
    }
    // Handle Ctrl + Enter for analyze
    if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        analyzeCode();
    }
});

acceptBtn.addEventListener('click', acceptChanges);

// Function to analyze code
async function analyzeCode() {
    const code = codeEditor.value.trim();
    if (!code) {
        alert('Please enter some code to analyze.');
        return;
    }

    // Show loading spinner and disable button
    loadingSpinner.classList.remove('hidden');
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = 'Analyzing...';

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: MODEL,
                messages: [
                    {
                        role: 'system',
                        content: 'You are an expert AI code assistant. Analyze the provided code, detect errors, fix them, and improve the code. Return your response as a valid JSON object with exactly two keys: "explanation" (a string using numbered or bulleted points for each issue and fix) and "corrected_code" (a string containing the fixed code). Do not include any extra text or formatting outside this JSON.'
                    },
                    {
                        role: 'user',
                        content: 'Analyze and fix this code:\n' + code
                    }
                ]
            })
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(`API request failed: ${response.status} - ${errorData.error?.message || response.statusText}`);
        }

        const data = await response.json();
        let content = data.choices[0].message.content.trim();
        
        // Try to parse as JSON, if not, assume it's plain text and extract
        let parsedResponse;
        try {
            parsedResponse = JSON.parse(content);
            
            // Normalize explanation - convert array to string if needed
            if (Array.isArray(parsedResponse.explanation)) {
                parsedResponse.explanation = parsedResponse.explanation.join('\n');
            }
            
            // Normalize corrected_code - convert array to string if needed
            if (Array.isArray(parsedResponse.corrected_code)) {
                parsedResponse.corrected_code = parsedResponse.corrected_code.join('\n');
            }
            
        } catch (jsonError) {
            // If not JSON, try to extract explanation and corrected_code from text
            // Use case-insensitive matching with dotAll flag to match across newlines
            const explanationMatch = content.match(/explanation[:\s]*(.+?)(?=corrected_code|$)/is);
            const codeMatch = content.match(/corrected_code[:\s]*(.+)/is);
            
            if (explanationMatch && explanationMatch[1] && codeMatch && codeMatch[1]) {
                parsedResponse = {
                    explanation: explanationMatch[1].trim(),
                    corrected_code: codeMatch[1].trim()
                };
            } else {
                // If still no match, log the content and throw error
                console.error('Failed to parse response:', content);
                throw new Error('Unable to parse response. Expected JSON or text with explanation and corrected_code.');
            }
        }

        // Display results
        explanationDiv.innerHTML = '';
        explanationDiv.appendChild(formatExplanationText(parsedResponse.explanation || 'No explanation provided.'));
        correctedCodePre.textContent = parsedResponse.corrected_code || '';
        responsePanel.classList.remove('hidden');

    } catch (error) {
        console.error('Error:', error);
        alert('An error occurred: ' + error.message);
    } finally {
        // Hide loading spinner and enable button
        loadingSpinner.classList.add('hidden');
        analyzeBtn.disabled = false;
        analyzeBtn.textContent = 'Analyze Code';
    }
}

// Function to accept changes
function acceptChanges() {
    codeEditor.value = correctedCodePre.textContent;
    responsePanel.classList.add('hidden');
    
    // Show success message
    successMessage.classList.remove('hidden');
    setTimeout(() => {
        successMessage.classList.add('hidden');
    }, 3000);
}
