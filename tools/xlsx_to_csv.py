"""Converts the UCI Online Retail II workbook (two sheets) to one CSV: python tools/xlsx_to_csv.py online_retail_II.xlsx online_retail_II.csv"""
import sys
import pandas as pd
src, dst = sys.argv[1], sys.argv[2]
sheets = pd.read_excel(src, sheet_name=None, engine="openpyxl")
pd.concat(sheets.values(), ignore_index=True).to_csv(dst, index=False)
