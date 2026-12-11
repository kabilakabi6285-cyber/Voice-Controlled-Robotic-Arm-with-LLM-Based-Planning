# 🤖 Voice-Controlled Robotic Arm with LLM-Based Planning

An AI-powered robotic arm simulation that transforms natural-language voice and text commands into structured robotic actions using Large Language Models (LLMs).

The system integrates **Google Gemini, Python, PyBullet, FastAPI, React and WebSockets** to enable intelligent command interpretation, task planning, simulated robotic execution and real-time feedback through an interactive dashboard.

---

## 📌 Project Overview

Traditional robotic systems often require predefined commands or manual programming to perform specific tasks. This project explores how Large Language Models can make robotic interaction more intuitive by allowing users to communicate with a robotic arm using natural language.

Users can provide voice or text instructions such as:

- "Pick up the red cube."
- "Move the red cube near the blue cube."
- "Place the yellow cube on the red cube."
- "Return the robotic arm to its home position."

The Gemini LLM interprets the instruction and generates a structured action plan. The backend processes the plan and controls the simulated robotic arm in PyBullet.

An interactive React dashboard displays the command, planning stages, execution progress, robot simulation, command history and feedback in real time.

## 🎯 Problem Statement

Conventional robotic control systems often depend on predefined instructions, manual inputs and specialized programming knowledge.

This creates a barrier for users who want to interact with robots using simple natural-language instructions.

The objective of this project is to explore an LLM-based approach to robotic task planning, enabling users to communicate with a robotic arm through voice and text while monitoring its actions through a real-time dashboard.

## 🎯 Objectives

- Develop a natural-language interface for robotic arm control.
- Integrate an LLM for understanding user instructions.
- Convert natural-language commands into structured robotic action plans.
- Execute planned actions in a PyBullet simulation.
- Monitor robotic movements and execution stages in real time.
- Provide meaningful feedback after task completion.
- Maintain command history and execution logs.

## ✨ Key Features

### 1. Voice and Text Command Interface
- Accepts natural-language instructions through voice and text.
- Converts spoken instructions into text using speech recognition.
- Allows users to interact with the robotic arm without manually writing robotic control instructions.

### 2. LLM-Based Task Planning
- Integrates Google Gemini API.
- Interprets natural-language instructions.
- Generates structured action plans based on the requested task.
- Converts high-level instructions into executable robotic operations.

### 3. Robotic Arm Simulation
- Uses PyBullet for physics-based robotic simulation.
- Simulates robotic arm movements and object manipulation.
- Supports pick-and-place operations involving colored cubes.
- Provides a simulated environment for testing robotic tasks.

### 4. Interactive Real-Time Dashboard
- React-based control interface.
- Displays robot simulation and execution status.
- Shows command processing stages.
- Provides camera and simulation controls.
- Displays telemetry and system information.

### 5. Real-Time Communication
- Uses FastAPI for backend services.
- Uses WebSockets for real-time communication between frontend and backend.
- Updates execution progress and robot status dynamically.

### 6. Feedback and Command History
- Displays execution feedback.
- Supports text-to-speech responses.
- Maintains command history and execution logs.
- Allows users to review previously executed commands.

## 🏗️ System Architecture

The system follows a frontend-backend architecture with LLM-based planning and robotic simulation.

```mermaid
flowchart TD
    A[User] --> B[Voice / Text Input]
    B --> C[React Dashboard]
    C --> D[FastAPI Backend]
    D --> E[Gemini LLM]
    E --> F[Natural Language Interpretation]
    F --> G[Structured Action Plan]
    G --> H[Robotic Action Execution]
    H --> I[PyBullet Simulation]
    I --> J[Execution Status]
    J --> K[Feedback Generation]
    K --> L[Dashboard and Text-to-Speech]
    D <--> M[WebSocket Communication]
    M <--> C
    D --> N[Command History and Logs]
```

## ⚙️ Technologies Used

| Technology | Purpose |
|---|---|
| Python | Backend development and robotic control |
| Google Gemini API | Natural-language understanding and task planning |
| PyBullet | Robotic arm simulation and physics |
| FastAPI | Backend API development |
| WebSockets | Real-time frontend-backend communication |
| React.js | Interactive dashboard |
| JavaScript | Frontend functionality |
| HTML5 | Dashboard structure |
| CSS3 | Dashboard styling |
| Git and GitHub | Version control and project management |

## 🔄 How the System Works

1. **User Input:** The user provides a voice or text command through the dashboard.
2. **Command Processing:** The frontend sends the instruction to the backend.
3. **LLM Interpretation:** Gemini interprets the natural-language instruction.
4. **Task Planning:** The LLM generates a structured sequence of robotic actions.
5. **Action Execution:** The backend processes the plan and sends the required movements to the simulated robotic arm.
6. **Simulation:** PyBullet executes the robotic movements and object manipulation.
7. **Real-Time Monitoring:** WebSockets communicate execution updates to the dashboard.
8. **Feedback Generation:** The system generates a response describing the task outcome.
9. **History Management:** The completed command and execution details are stored for future reference.

## 📂 Project Structure

The following is a representative structure. Update it to match the actual repository before publishing.

```text
Voice-Controlled-Robotic-Arm-with-LLM-Based-Planning/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── venv/
│
├── server.py
├── run_dashboard.py
├── main.py
├── test_gemini.py
├── command_history.json
├── requirements.txt
├── .env.example
├── .gitignore
└── README.md
```

Actual filenames and folders may differ depending on the project version.

## 💻 Installation and Setup

### Prerequisites

Install the following before running the project:

- Python 3.10 or later (use the version supported by your dependencies).
- Node.js and npm.
- Git.
- Google Gemini API key.

### 1. Clone the Repository

```bash
git clone https://github.com/kabilakabi6285-cyber/Voice-Controlled-Robotic-Arm-with-LLM-Based-Planning.git
```

Navigate to the project directory:

```bash
cd Voice-Controlled-Robotic-Arm-with-LLM-Based-Planning
```

### 2. Backend Setup

Create a Python virtual environment:

```bash
python -m venv venv
```

Activate the environment on Windows:

```powershell
.\venv\Scripts\Activate.ps1
```

Install the Python dependencies:

```bash
pip install -r requirements.txt
```

### 3. Environment Configuration

Create a `.env` file in the backend root directory.

Example:

```env
GEMINI_API_KEY=your_gemini_api_key
```

Replace the placeholder with your own API key.

**Security:** Never upload your actual `.env` file or API keys to GitHub. Keep `.env` in `.gitignore`.

### 4. Frontend Setup

Open another terminal:

```bash
cd frontend
```

Install the dependencies:

```bash
npm install
```

## ▶️ Running the Application

The application requires both the backend and frontend to run simultaneously.

### Terminal 1 – Backend

From the project root:

```powershell
.\venv\Scripts\Activate.ps1
python run_dashboard.py
```

The backend runs at:

```text
http://localhost:8000
```

### Terminal 2 – Frontend

Navigate to the frontend directory:

```bash
cd frontend
npm run dev
```

The Vite development server typically runs at:

```text
http://localhost:5173
```

Open the frontend URL in your browser to access the robotic arm dashboard.

## 🗣️ Example Commands

The following are examples of natural-language instructions intended for the system:

| Command | Expected task |
| Pick up the red cube | Grasp the red cube |
| Move the red cube near the blue cube | Relocate the red cube |
| Place the yellow cube on the red cube | Perform a stacking operation |
| Move the blue cube to the left | Change the cube's position |
| Return to home position | Move the arm to its home configuration |

Actual execution depends on the available objects, supported action types and simulation configuration.



Some of the important engineering challenges involved in this project include:

- Connecting natural-language instructions with executable robotic actions.
- Converting LLM-generated plans into structured backend operations.
- Coordinating asynchronous communication between frontend and backend.
- Managing real-time robot simulation updates.
- Handling command execution states and feedback.
- Maintaining consistent command history and execution records.
- Integrating voice input with an interactive robotic control interface.

## 🚀 Future Enhancements

- Integration with a physical robotic arm.
- Improved inverse kinematics and motion planning.
- Computer vision for object detection and localization.
- More robust object manipulation and collision avoidance.
- Improved LLM planning with validation and safety constraints.
- Support for more complex multi-step robotic tasks.
- Enhanced execution verification and recovery mechanisms.
- Integration with additional robotics frameworks such as ROS 2.

## 📚 Learning Outcomes

Through this project, I explored and implemented concepts involving:

- Large Language Model integration.
- Natural-language processing for robotic task planning.
- Python backend development.
- REST API development using FastAPI.
- Real-time communication using WebSockets.
- React-based dashboard development.
- Physics-based robotic simulation using PyBullet.
- Integration of AI models with robotics applications.

## 🔮 Project Vision

The long-term vision is to make robotic interaction more accessible by combining natural-language intelligence with robotic automation.

By connecting LLM-based reasoning, structured action planning and robotic execution, this project explores a more intuitive approach to human-robot interaction.

## 👩‍💻 Author

**Kabila**

Computer Science and Engineering – AI & Robotics

GitHub: [@kabilakabi6285-cyber](https://github.com/kabilakabi6285-cyber)

---

⭐ If you find this project interesting, consider giving the repository a star!

**Note:** This project currently focuses on robotic arm simulation using PyBullet. Physical robotic arm integration is a potential future enhancement.
