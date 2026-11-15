from tkinter import *
import tkinter as tk
import math
from tkinter import messagebox, simpledialog


class ArithmeticWindow:
    def __init__(self, master):
        self.master = master
        self.window = tk.Toplevel(master)
        self.window.title("Arithmetic Window")
        self.window.geometry("250x100")
        self.window.configure(bg="white")


        button_frame = tk.Frame(self.window, bg="white")
        button_frame.pack(pady=10)


        Rtbtn1 = tk.Button(button_frame, text="Subtraction", command=self.open_Subtraction_Window, bg="black", fg="white", width = 35)
        Rtbtn1.pack(pady=2)
        Rtbtn2 = tk.Button(button_frame, text="Division", command=self.open_Division_Window, bg="black", fg="white", width = 35)
        Rtbtn2.pack(pady=2)

    def open_Subtraction_Window(self):
        Subtraction_Window(self.window)

    def open_Division_Window(self):
        Division_Window(self.window)


class Subtraction_Window:
    def __init__(self, master):
        self.window = tk.Toplevel(master)
        self.window.title("Subtraction Window")
        self.window.geometry("380x260")
        self.window.configure(bg="white")
        
        button_frame = tk.Frame(self.window, bg="white")
        button_frame.pack(pady=10)


        Rtbtn1 = tk.Button(button_frame, text="Decimal", command=self.open_Decimal_Window, bg="black", fg="white", width = 35)
        Rtbtn1.pack(pady=2)
        Rtbtn2 = tk.Button(button_frame, text="IEEE", command=self.open_IEEE_Window, bg="black", fg="white", width = 35)
        Rtbtn2.pack(pady=2)

    def open_Decimal_Window(self):
        SubIEEE_Window(self.window)

    def open_IEEE_Window(self):
        Binary_Window(self.window)

        
class SubDec_Window:
    def __init__(self, master):
        self.window = tk.Toplevel(master)
        self.window.title("Subtraction Window")
        self.window.geometry("380x260")
        self.window.configure(bg="white")

class SubIEEE_Window:
    def __init__(self, master):
        self.window = tk.Toplevel(master)
        self.window.title("Subtraction Window")
        self.window.geometry("380x260")
        self.window.configure(bg="white")

        

class Division_Window:
    def __init__(self, master):
        self.window = tk.Toplevel(master)
        self.window.title("Division Window")
        self.window.geometry("380x260")
        self.window.configure(bg="white")

        button_frame = tk.Frame(self.window, bg="white")
        button_frame.pack(pady=10)


        Rtbtn1 = tk.Button(button_frame, text="Decimal", command=self.open_DivDec_Window, bg="black", fg="white", width = 35)
        Rtbtn1.pack(pady=2)
        Rtbtn2 = tk.Button(button_frame, text="IEEE", command=self.open_DivIEEE_Window, bg="black", fg="white", width = 35)
        Rtbtn2.pack(pady=2)

    def open_DivDec_Window(self):
        DivDec_Window(self.window)

    def open_DivIEEE_Window(self):
        DivIEEE_Window(self.window)
        


class DivDec_Window:
    def __init__(self, master):
        self.window = tk.Toplevel(master)
        self.window.title("Subtraction Window")
        self.window.geometry("380x260")
        self.window.configure(bg="white")

        num = simpledialog.askfloat("OP1","                    Operand 1                   ")
        if not num:
            self.window.destroy()
            return

        digits = simpledialog.askinteger("OP2","                    Operand 2                   ")
        if digits is None:
            self.window.destroy()
            return

class DivIEEE_Window:
    def __init__(self, master):
        self.window = tk.Toplevel(master)
        self.window.title("Subtraction Window")
        self.window.geometry("380x260")
        self.window.configure(bg="white")

        num = simpledialog.askfloat("OP1","                    Operand 1                   ")
        if not num:
            self.window.destroy()
            return

        digits = simpledialog.askinteger("OP2","                    Operand 2                   ")
        if digits is None:
            self.window.destroy()
            return