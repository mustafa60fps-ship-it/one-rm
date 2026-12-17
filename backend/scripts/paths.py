"""Where things are. Scripts live in backend/scripts; the generated dashboard data goes to the frontend."""
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent       # my-app/backend
DATA_DIR = BACKEND_DIR / 'data'                            # source Excel files
FRONTEND_DIR = BACKEND_DIR.parent / 'frontend'             # my-app/frontend
FEATURES = FRONTEND_DIR / 'src' / 'features'               # generated *.ts data files go under <feature>/data/
PUBLIC_DIR = FRONTEND_DIR / 'public'
