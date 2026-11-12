from tkinter import *
import tkinter as tk
import math
from tkinter import messagebox, simpledialog


class arithmeticwindow:
    def __init__(self, master):
        self.master = master
        self.window = tk.Toplevel(master)
        self.window.title("Arithmetic Window")
        self.window.geometry("250x150")
        self.window.configure(bg="white")


        button_frame = tk.Frame(self.window, bg="white")
        button_frame.pack(pady=10)


        Rtbtn1 = tk.Button(button_frame, text="Decimal", command=self.open_Decimal_Window, bg="black", fg="white", width = 35)
        Rtbtn1.pack(pady=2)
        Rtbtn2 = tk.Button(button_frame, text="Binary", command=self.open_Binary_Window, bg="black", fg="white", width = 35)
        Rtbtn2.pack(pady=2)

    def open_Decimal_Window(self):
        Decimal_Window(self.window)

    def open_Binary_Window(self):
        messagebox.showinfo("Binary", "Binary window not implemented yet.")







