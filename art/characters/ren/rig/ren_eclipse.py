"""Thin wrapper: the Ashen Eclipse style now lives in art/characters/_shared/pose_style.py (style 'ren_ecl'; REN_ECLIPSE=1 still selects it)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "_shared")); import pose_style
def apply(c, sx=0.0): return pose_style.apply(c, sx)
