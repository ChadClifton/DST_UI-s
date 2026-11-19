# DST_UI's

Terminal Commands:
pip install -r requirements.txt 
uvicorn app:app --reload --port 8000

----------------------------------------------------------------------------

The AI Improved platform follows an MVC layout:
- `templates/ai_genomic_platform.html` contains the view.
- `static/js/app-model.js` contains client state and dataset configuration.
- `static/js/app-controller.js` contains interaction and API controller logic.
- `static/css/styles.css` contains page-specific styling.
- `genomclear-backend/app.py` serves the view and static assets alongside the API.

Run the backend from `AI Improved/genomclear-backend` and open `http://localhost:8000/`.

----------------------------------------------------------------------------

The UCD platform follows the same MVC layout:
- `UCD/templates/ucd_genomic_platform.html` contains the view.
- `UCD/static/js/app-model.js` contains client state and dataset configuration.
- `UCD/static/js/app-controller.js` contains interaction and API controller logic.
- `UCD/static/css/styles.css` contains page-specific styling.
- `UCD/genomclear-backend/app.py` serves the view and static assets alongside the API.

Run the UCD backend from `UCD/genomclear-backend` and open `http://localhost:8000/`.

----------------------------------------------------------------------------

The Original baseline platform now follows the same MVC layout:
- `Original/templates/ucd_genomic_platform_baseline.html` contains the view.
- `Original/static/js/app-model.js` contains client state and configuration.
- `Original/static/js/app-controller.js` contains interaction and API controller logic.
- `Original/static/css/styles.css` contains page-specific styling.
- `Original/genomclear-backend/app.py` serves the view and static assets alongside the API.

Run the baseline backend from `Original/genomclear-backend` and open `http://localhost:8000/`.
