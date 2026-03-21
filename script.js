// Get DOM elements
const codeEditor = document.getElementById('code-editor');
const analyzeBtn = document.getElementById('analyze-btn');
const loadingSpinner = document.getElementById('loading-spinner');
const responsePanel = document.getElementById('response-panel');
const explanationDiv = document.getElementById('explanation');
const correctedCodePre = document.getElementById('corrected-code');
const acceptBtn = document.getElementById('accept-btn');
const successMessage = document.getElementById('success-message');

// API configuration
const API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const API_KEY = 'sk-or-v1-19eafcfc70a0fb4207033808a62d9c620afca211c9098sc71ea308332562714b4'; // Replace with your actual OpenRouter API key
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
                        content: 'You are an expert AI code assistant. Analyze the provided code, detect errors, fix them, and improve the code. Return your response as a valid JSON object with exactly two keys: "explanation" (a string explaining the issues and fixes) and "corrected_code" (a string containing the fixed code). Do not include any other text or formatting.'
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
        } catch (jsonError) {
            // If not JSON, try to extract explanation and corrected_code from text
            const explanationMatch = content.match(/explanation[:\s]*(.+?)(?=corrected_code|$)/i);
            const codeMatch = content.match(/corrected_code[:\s]*(.+)/i);
            if (explanationMatch && codeMatch) {
                parsedResponse = {
                    explanation: explanationMatch[1].trim(),
                    corrected_code: codeMatch[1].trim()
                };
            } else {
                throw new Error('Unable to parse response. Expected JSON or text with explanation and corrected_code.');
            }
        }

        // Display results
        explanationDiv.innerHTML = parsedResponse.explanation;
        correctedCodePre.textContent = parsedResponse.corrected_code;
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
