
import tkinter as tk

def say_hi():
   print("")

#IEEE Window
class arithmeticindow:
    def __init__(self, master):
        new_window = tk.Toplevel(master)
        new_window.title("Arithmetic Window")
        new_window.geometry("250x150")
        new_window.configure(bg="white")

        button_frame = tk.Frame(new_window, bg="white")
        button_frame.pack(pady=10)

        Rndbtn1 = tk.Button(button_frame, text="Truncate", command=say_hi, bg="black", fg="white", width = 35)
        Rndbtn1.pack(pady=2)
        Rndbtn2 = tk.Button(button_frame, text="Round up", command=say_hi, bg="black", fg="white", width = 35)
        Rndbtn2.pack(pady=2)
        Rndbtn3 = tk.Button(button_frame, text="Round down", command=say_hi, bg="black", fg="white", width = 35)
        Rndbtn3.pack(pady=2)
        Rndbtn4 = tk.Button(button_frame, text="R Ties to even", command=say_hi, bg="black", fg="white", width = 35)
        Rndbtn4.pack(pady=2)
