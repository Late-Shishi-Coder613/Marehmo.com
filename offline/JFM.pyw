# Double-click to open the offline copy of the site. Needs Python 3.10 or newer.
# With a portable Python, run:  path\to\pythonw.exe path\to\JFM.pyw
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jfm_app.server import main  # noqa: E402

main()
