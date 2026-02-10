const apiKey = "AIzaSyAap_LoDDUP7p3VShFV6uOyXH53V_UWdpA"; // Set by environment
const modelName = "gemini-2.5-flash-preview-09-2025";
        
let quizData = [];
let userAnswers = []; // To track previous answers
let currentQuestionIndex = 0;
let score = 0;

const setupSection = document.getElementById('setup-section');
const loadingSection = document.getElementById('loading-section');
const quizContainer = document.getElementById('quiz-container');
const resultSection = document.getElementById('result-section');
const generateBtn = document.getElementById('generate-btn');
const fileInput = document.getElementById('pdf-upload');
const fileListDisplay = document.getElementById('file-list');
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');

fileInput.addEventListener('change', () => {
    fileListDisplay.innerHTML = '';
    Array.from(fileInput.files).forEach(file => {
        const div = document.createElement('div');
        div.className = 'flex items-center justify-between bg-white border border-slate-200 p-2 px-3 rounded-lg text-sm';
        div.innerHTML = `<span class="truncate pr-4">📄 ${file.name}</span> <span class="text-slate-400 text-xs whitespace-nowrap">${(file.size / 1024).toFixed(0)} KB</span>`;
        fileListDisplay.appendChild(div);
    });
});

const fileToBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = error => reject(error);
});

async function callGemini(payload, retries = 5) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
    for (let i = 0; i < retries; i++) {
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (response.ok) return await response.json();
            if (response.status === 429) throw new Error('Quota exceeded');
        } catch (e) {
            if (i === retries - 1) throw e;
            await new Promise(r => setTimeout(r, Math.pow(2, i) * 1000));
        }
    }
}

generateBtn.addEventListener('click', async () => {
    const files = fileInput.files;
    if (files.length === 0) return alert("Please upload at least one PDF document.");

    setupSection.classList.add('hidden');
    loadingSection.classList.remove('hidden');

    try {
        const fileParts = await Promise.all(Array.from(files).map(async (file) => {
            const base64Data = await fileToBase64(file);
            return { inlineData: { mimeType: "application/pdf", data: base64Data } };
        }));

        const systemPrompt = `You are a SEBI Grade A Examination Expert.
        Generate exactly 50-question MCQ quiz based ONLY on the provided document(s).
        
        EXAM STANDARDS:
        - Difficulty: High (equivalent to SEBI Grade A Phase 1 or 2). Focus on conceptual clarity, regulatory nuances, and analytical reasoning.
        - Options: Exactly 5 options (A, B, C, D, E) for every question.
        - Explanations: Provide a comprehensive explanation for the correct answer, including why other options are incorrect if necessary.
        
        RESPONSE FORMAT:
        Return ONLY valid JSON.
        {
            "quiz": [
                {
                    "question": "The question text...",
                    "options": ["Opt 1", "Opt 2", "Opt 3", "Opt 4", "Opt 5"],
                    "correctIndex": 0,
                    "explanation": "Detailed professional reasoning..."
                }
            ]
        }`;

        const payload = {
            contents: [{
                parts: [
                    { text: "Frame 50 SEBI Grade A level questions based on these documents. Ensure high analytical difficulty." },
                    ...fileParts
                ]
            }],
            systemInstruction: { parts: [{ text: systemPrompt }] },
            generationConfig: { 
                responseMimeType: "application/json",
                temperature: 0.7
            }
        };

        const result = await callGemini(payload);
        const rawResponse = result.candidates[0].content.parts[0].text;
        quizData = JSON.parse(rawResponse).quiz;
        userAnswers = new Array(quizData.length).fill(null);
        
        startQuiz();
    } catch (error) {
        console.error(error);
        alert("Failed to generate quiz. Please check your connection or file size.");
        setupSection.classList.remove('hidden');
        loadingSection.classList.add('hidden');
    }
});

function startQuiz() {
    loadingSection.classList.add('hidden');
    quizContainer.classList.remove('hidden');
    currentQuestionIndex = 0;
    score = 0;
    renderQuestion();
}

function renderQuestion() {
    const q = quizData[currentQuestionIndex];
    const answeredIndex = userAnswers[currentQuestionIndex];
    
    document.getElementById('question-progress').innerText = `Question ${currentQuestionIndex + 1} of ${quizData.length}`;
    document.getElementById('question-text').innerText = q.question;
    
    // Show/Hide Prev Button
    if (currentQuestionIndex > 0) {
        prevBtn.classList.remove('hidden');
    } else {
        prevBtn.classList.add('hidden');
    }

    const optionsList = document.getElementById('options-list');
    optionsList.innerHTML = '';

    q.options.forEach((opt, index) => {
        const btn = document.createElement('button');
        btn.className = "option-card w-full text-left p-4 rounded-xl border-2 border-slate-200 transition-all font-medium text-slate-700 bg-white";
        btn.innerHTML = `<span class="inline-block w-6 text-slate-400 font-bold">${String.fromCharCode(65 + index)}.</span> ${opt}`;
        
        // If already answered, show the result state
        if (answeredIndex !== null) {
            if (index === q.correctIndex) {
                btn.classList.add('correct');
            } else if (index === answeredIndex) {
                btn.classList.add('wrong');
            }
            btn.disabled = true;
        } else {
            btn.onclick = () => handleAnswer(index, btn);
        }
        
        optionsList.appendChild(btn);
    });

    if (answeredIndex !== null) {
        showFeedback(answeredIndex === q.correctIndex, q);
        nextBtn.classList.remove('hidden');
        nextBtn.innerText = currentQuestionIndex === quizData.length - 1 ? "Finish Quiz" : "Next Question";
    } else {
        document.getElementById('feedback-area').classList.add('hidden');
        nextBtn.classList.add('hidden');
    }
}

function handleAnswer(selectedIndex, element) {
    if (userAnswers[currentQuestionIndex] !== null) return;
    
    userAnswers[currentQuestionIndex] = selectedIndex;
    const q = quizData[currentQuestionIndex];
    const optionsButtons = document.querySelectorAll('.option-card');
    const isCorrect = selectedIndex === q.correctIndex;

    if (isCorrect) {
        score++;
        element.classList.add('correct');
    } else {
        element.classList.add('wrong');
        optionsButtons[q.correctIndex].classList.add('correct');
    }

    showFeedback(isCorrect, q);
    document.getElementById('score-display').innerText = `Score: ${score}`;
    nextBtn.classList.remove('hidden');
    nextBtn.innerText = currentQuestionIndex === quizData.length - 1 ? "Finish Quiz" : "Next Question";
    
    // Disable all buttons after answering
    optionsButtons.forEach(btn => btn.disabled = true);
}

function showFeedback(isCorrect, questionObj) {
    const area = document.getElementById('feedback-area');
    area.classList.remove('hidden');
    
    if (isCorrect) {
        area.className = "mt-6 p-5 rounded-xl text-sm leading-relaxed bg-green-50 border border-green-200 text-green-800";
        area.innerHTML = `<div class="flex items-center gap-2 mb-2 font-bold"><span class="text-lg">✓</span> Correct!</div>`;
    } else {
        area.className = "mt-6 p-5 rounded-xl text-sm leading-relaxed bg-red-50 border border-red-200 text-red-800";
        area.innerHTML = `<div class="flex items-center gap-2 mb-2 font-bold"><span class="text-lg">✗</span> Incorrect</div>
                         <p class="mb-2"><strong>Correct Answer:</strong> ${questionObj.options[questionObj.correctIndex]}</p>`;
    }
    
    area.innerHTML += `<div class="mt-2 pt-2 border-t border-current opacity-80">
                        <strong>Explanation:</strong> ${questionObj.explanation}
                      </div>`;
}

nextBtn.addEventListener('click', () => {
    if (currentQuestionIndex < quizData.length - 1) {
        currentQuestionIndex++;
        renderQuestion();
    } else {
        showFinalResults();
    }
});

prevBtn.addEventListener('click', () => {
    if (currentQuestionIndex > 0) {
        currentQuestionIndex--;
        renderQuestion();
    }
});

function showFinalResults() {
    quizContainer.classList.add('hidden');
    resultSection.classList.remove('hidden');
    const percentage = (score / quizData.length) * 100;
    let message = percentage >= 80 ? "Excellent Mastery!" : percentage >= 50 ? "Good Effort!" : "Keep Studying!";
    document.getElementById('final-score').innerText = `${message} You scored ${score} out of ${quizData.length}.`;
}