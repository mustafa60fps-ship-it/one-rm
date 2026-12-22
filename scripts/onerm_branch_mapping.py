"""
One-off helper that wrote data/OneRM_Branch_Region_Mapping.xlsx (the reference table used by
build_onerm_data.py). Kept so the mapping rules are visible. Edit the Excel, not this file, to correct a branch.

IMPORTANT: region and city are NOT columns in OneRMAnalyticsDummy2.xlsx. They come from this mapping,
which reads the city from the branch name and assigns the city to one of the 6 dashboard regions.
"""
import sys
from pathlib import Path

import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'OneRM_Branch_Region_Mapping.xlsx'

# City (as read from the branch name) -> region
CITY_REGION = {
    # Jakarta region: Jakarta and the surrounding Jabodetabek cities (same rule as the mortgage pages)
    'Jakarta': 'Jakarta', 'Tangerang': 'Jakarta', 'Serpong': 'Jakarta', 'Bekasi': 'Jakarta', 'Bogor': 'Jakarta',
    'Cibinong': 'Jakarta', 'Cileungsi': 'Jakarta', 'Cibubur': 'Jakarta', 'Depok': 'Jakarta',
    # Jabar & Jateng (incl. Yogyakarta, same as the mortgage pages)
    'Bandung': 'Jabar & Jateng', 'Cianjur': 'Jabar & Jateng', 'Cirebon': 'Jabar & Jateng', 'Garut': 'Jabar & Jateng',
    'Purwakarta': 'Jabar & Jateng', 'Karawang': 'Jabar & Jateng', 'Sukabumi': 'Jabar & Jateng', 'Tasikmalaya': 'Jabar & Jateng',
    'Semarang': 'Jabar & Jateng', 'Solo': 'Jabar & Jateng', 'Salatiga': 'Jabar & Jateng', 'Kudus': 'Jabar & Jateng',
    'Kebumen': 'Jabar & Jateng', 'Magelang': 'Jabar & Jateng', 'Purwokerto': 'Jabar & Jateng', 'Tegal': 'Jabar & Jateng',
    'Yogyakarta': 'Jabar & Jateng',
    # Jawa Timur & Bali Nusra
    'Surabaya': 'Jawa Timur & Bali Nusra', 'Sidoarjo': 'Jawa Timur & Bali Nusra', 'Gresik': 'Jawa Timur & Bali Nusra',
    'Malang': 'Jawa Timur & Bali Nusra', 'Pasuruan': 'Jawa Timur & Bali Nusra', 'Jember': 'Jawa Timur & Bali Nusra',
    'Banyuwangi': 'Jawa Timur & Bali Nusra', 'Situbondo': 'Jawa Timur & Bali Nusra', 'Bojonegoro': 'Jawa Timur & Bali Nusra',
    'Jombang': 'Jawa Timur & Bali Nusra', 'Kediri': 'Jawa Timur & Bali Nusra', 'Madiun': 'Jawa Timur & Bali Nusra',
    'Ponorogo': 'Jawa Timur & Bali Nusra', 'Denpasar': 'Jawa Timur & Bali Nusra', 'Mataram': 'Jawa Timur & Bali Nusra',
    'Kupang': 'Jawa Timur & Bali Nusra',
    # Sumatera (incl. Riau Islands and Bangka)
    'Medan': 'Sumatera', 'Tebing Tinggi': 'Sumatera', 'Lhokseumawe': 'Sumatera', 'Padang': 'Sumatera',
    'Pekanbaru': 'Sumatera', 'Palembang': 'Sumatera', 'Jambi': 'Sumatera', 'Lampung': 'Sumatera',
    'Pangkal Pinang': 'Sumatera', 'Batam': 'Sumatera', 'Tanjung Pinang': 'Sumatera',
    # Indonesia Timur & Kalimantan
    'Balikpapan': 'Indonesia Timur & Kalimantan', 'Samarinda': 'Indonesia Timur & Kalimantan',
    'Banjarmasin': 'Indonesia Timur & Kalimantan', 'Palangkaraya': 'Indonesia Timur & Kalimantan',
    'Pontianak': 'Indonesia Timur & Kalimantan', 'Singkawang': 'Indonesia Timur & Kalimantan',
    'Tarakan': 'Indonesia Timur & Kalimantan', 'Makassar': 'Indonesia Timur & Kalimantan',
    'Manado': 'Indonesia Timur & Kalimantan', 'Kendari': 'Indonesia Timur & Kalimantan',
    'Ambon': 'Indonesia Timur & Kalimantan', 'Jayapura': 'Indonesia Timur & Kalimantan',
    'Timika': 'Indonesia Timur & Kalimantan',
}

# Branch names whose city cannot be read with the simple "City - Location" rule
SPECIAL = {
    'Jakata - Senayan City': ('Jakarta', 'City read as Jakarta: "Jakata" looks like a typo of Jakarta in the source'),
    'Cibubur Kota Wisata': ('Cibubur', 'City read from the branch name'),
    'Cisalak': ('Depok', 'Cisalak is in Depok (general knowledge, not in the source)'),
    'Icon Medan': ('Medan', 'City read from the branch name'),
    'Panam': ('Pekanbaru', 'Panam is an area of Pekanbaru (general knowledge, not in the source)'),
    'Lhoksumawe': ('Lhokseumawe', 'City read from the branch name'),
    'Kuala Kencana': ('Timika', 'Kuala Kencana is in Mimika, Papua, near Timika (general knowledge, not in the source)'),
    'Tembaga Pura I': ('Timika', 'Tembagapura is in Mimika, Papua, near Timika (general knowledge, not in the source)'),
    'KC Millenium Jakarta': ('Jakarta', 'City read from the branch name'),
    'KC SOUTH QUARTER': ('Jakarta', 'South Quarter is an office complex in South Jakarta (general knowledge, not in the source)'),
    'KCP Green Office Park BSD': ('Tangerang', 'BSD is in Tangerang (general knowledge, not in the source)'),
    'KCP Jakarta - Graha CIMB Niaga 2': ('Jakarta', 'City read from the branch name'),
    'KCP Jakarta - Pantai Indah Kapuk': ('Jakarta', 'City read from the branch name'),
    'KCP Karawang Rolling Hills': ('Karawang', 'City read from the branch name'),
    'KCP Medan Cemara Asri': ('Medan', 'City read from the branch name'),
    'KCP Pekanbaru': ('Pekanbaru', 'City read from the branch name'),
    'KCP Pekanbaru - Harapan Raya - PHR': ('Pekanbaru', 'City read from the branch name'),
    'KCP Singkawang Diponegoro': ('Singkawang', 'City read from the branch name'),
    'KCP SUMARECON BEKASI': ('Bekasi', 'City read from the branch name'),
    'KCP Tanah Abang': ('Jakarta', 'Tanah Abang is in Central Jakarta (general knowledge, not in the source)'),
    'KCP Wisma Metropolitan': ('Jakarta', 'Wisma Metropolitan is on Jl. Sudirman, Jakarta (general knowledge, not in the source)'),
    'PSO - KCP - Palembang Soekamto': ('Palembang', 'City read from the branch name'),
    'KCPS Jakarta - Metro Pondok Indah': ('Jakarta', 'City read from the branch name'),
    'KCPS Jakarta- Rawamangun Arion': ('Jakarta', 'City read from the branch name'),
    'KCS Malang - A Yani (SML)': ('Malang', 'City read from the branch name'),
    'Head Office-Human Resources': (None, 'Not a regional branch; no city or region can be read'),
    'Centralized Private Banking Operation': (None, 'Not a regional branch; no city or region can be read'),
}
# KCS / KCPS read as "Kantor Cabang (Pembantu) Syariah": counted under the Syariah region
SYARIAH_PREFIXES = ('KCS ', 'KCPS ')


def city_of(name):
    if name in SPECIAL:
        return SPECIAL[name]
    return name.split(' - ')[0].strip(), 'City read from the branch name ("City - Location")'


def main(src):
    bl = pd.read_excel(src, sheet_name='Branch List')
    rows = []
    for code, name in zip(bl['Branch_Code'], bl['Branch_Name']):
        city, basis = city_of(name)
        if name.startswith(SYARIAH_PREFIXES):
            region, rbasis = 'Syariah', 'KCS / KCPS read as a Syariah branch (assumption, please confirm)'
        elif city is None:
            region, rbasis = 'Not mapped', 'Needs a decision from the business'
        elif city in CITY_REGION:
            region, rbasis = CITY_REGION[city], f'{city} assigned to {CITY_REGION[city]} (assumption, please confirm)'
        else:
            raise SystemExit(f'No region rule for city "{city}" (branch "{name}")')
        rows.append([f'{int(code):05d}', name, city or '', region, basis, rbasis])

    wb = Workbook()
    ws = wb.active
    ws.title = 'Mapping'
    head = ['Branch_Code', 'Branch_Name', 'City', 'Region', 'How the city was read', 'How the region was set']
    ws.append(head)
    for r in rows:
        ws.append(r)
    for i, w in enumerate([12, 38, 16, 28, 62, 62], start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
    for c in ws[1]:
        c.font = Font(name='Arial', bold=True, color='FFFFFF')
        c.fill = PatternFill('solid', fgColor='A8232A')
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.font = Font(name='Arial')
        if row[3].value == 'Not mapped':
            for c in row:
                c.fill = PatternFill('solid', fgColor='FFF2CC')
    ws.freeze_panes = 'C2'
    ws.auto_filter.ref = f'A1:F{ws.max_row}'
    rd = wb.create_sheet('Read_Me')
    for k, v in [
        ('What this is', 'Reference table for One RM Analytics: which City and Region each branch belongs to.'),
        ('Why it exists', 'OneRMAnalyticsDummy2.xlsx has Branch_Code and Branch_Name but NO City or Region column. '
                          'The dashboard groups by the 6 CA Platform regions, so this table links each branch to one.'),
        ('Status', 'ASSUMPTIONS, NOT SOURCE DATA. City is read from the branch name; region follows the rules used on the '
                   'mortgage pages (Jabodetabek -> Jakarta, Yogyakarta -> Jabar & Jateng, Bali/NTB/NTT -> Jawa Timur & Bali Nusra). '
                   'KCS/KCPS branches are treated as Syariah. Please confirm or correct.'),
        ('Not mapped', 'Head Office-Human Resources and Centralized Private Banking Operation are not regional branches. '
                       'They are shown as "Not mapped" until the business decides where they belong.'),
        ('How to change', 'Edit the Region or City column here, save, then run: npm run data:onerm'),
        ('Later', 'In the secure system this should come from the bank\'s official branch master table in SQL.'),
    ]:
        rd.append([k, v])
    rd.column_dimensions['A'].width = 18
    rd.column_dimensions['B'].width = 120
    for row in rd.iter_rows():
        row[0].font = Font(name='Arial', bold=True)
        row[1].font = Font(name='Arial')
        row[1].alignment = Alignment(wrap_text=True, vertical='top')
    wb.save(OUT)
    print(f'Wrote {OUT} ({len(rows)} branches)')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'data' / 'OneRMAnalyticsDummy2.xlsx')
