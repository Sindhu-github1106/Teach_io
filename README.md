# Teach.io

Teach.io is a personalized browser-based study platform that helps students learn from their own material. It adapts to user interests and generates interactive learning tools such as quizzes, flashcards, mind maps, and guided study sessions.

The system is fully client-side, storing user data locally while using AI to dynamically generate content based on uploaded material and user preferences.

## Live Demo

https://brilliant-douhua-fa6620.netlify.app/

## Key Features

### Personalized Learning

* User interest selection during signup to tailor generated content
* Personalized study aids such as mnemonics and podcasts
* Profile-based customization with editable interests and preferences

### Content Driven Workflow

* Create subjects and units to organize study material
* Upload or paste notes which serve as the knowledge base
* All outputs are generated from user-provided content

### AI Powered Tools

* Quiz generation with subject and unit selection
* Flashcards for active recall
* Mind maps for structured understanding
* Study assistant that answers questions using uploaded material
* Teach Back mode for reinforcing concepts through explanation

### Assignment Support

* Upload assignments and grading rubrics
* Automated grading with feedback and improvement suggestions
* Supports PDF, DOCX, and text input

### Learning Dashboard

* Study streak tracking
* Quiz performance and usage metrics
* Recent activity overview
* Progress visualization

### System Design

* Fully client-side architecture with no backend dependency
* Local storage based user accounts and session handling
* Modular interface with feature-specific views

## Tech Stack

* HTML
* CSS
* JavaScript
* External AI APIs for content generation

## Project Structure

```
.
├── scripts        # Core logic and feature modules
├── styles         # UI styling
└── teachio.html   # Entry point
```

## How It Works

Users create subjects and units and add their own study material. This material becomes the context for all generated content. The system uses AI to transform this input into quizzes, flashcards, explanations, and other learning tools.

User preferences and interests influence how content is generated, making the experience more relevant and personalized.

All data is stored locally, enabling a fast and self-contained experience without requiring server-side infrastructure.

## Setup

1. Clone the repository
   git clone https://github.com/your-username/Teach_io.git

2. Open the project directory
   cd Teach_io

3. Open teachio.html in a browser

## Configuration

Replace the placeholder API key in the code with your own key to enable AI features.

## Design Highlights

* Sidebar-based navigation with modular feature separation
* Consistent UI across dashboard, library, and study tools
* Lightweight architecture optimized for responsiveness
* Clear separation between data (user content) and generated outputs

## Future Improvements

* Cloud sync and multi-device support
* Authentication with backend integration
* More advanced analytics and progress tracking
* Collaborative learning features

## License

This project is intended for educational and demonstration purposes.
