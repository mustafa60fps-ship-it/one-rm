#!/usr/bin/env python
"""Django command line for the CA Platform API.  Start it with:  python backend/manage.py runserver 8000"""
import os
import sys


def main():
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ca_backend.settings')
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            'Django is not installed in this Python. In Anaconda Prompt:  conda install django  '
            '(ask IT first if installs need approval).'
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()
