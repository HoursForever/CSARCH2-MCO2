from tkinter import *
import tkinter as tk
import math
from tkinter import messagebox, simpledialog


class RoundingWindow:
    def __init__(self, master):
        self.master = master
        self.window = tk.Toplevel(master)
        self.window.title("Rounding Window")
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


class Decimal_Window:
    def __init__(self, master):
        self.window = tk.Toplevel(master)
        self.window.title("IEEE Window")
        self.window.geometry("380x260")
        self.window.configure(bg="white")
        
        num = simpledialog.askfloat("Num","                     Input a number                     ")
        if not num:
            self.window.destroy()
            return

        digits = simpledialog.askinteger("Digits","          Round to how many fractional digits?          ")
        if digits is None:
            self.window.destroy()
            return

        #Truncate
        numberStr = str(num)
        digit_count = 0


        truncans = []
        for char in numberStr:
            if char.isdigit():
                if digit_count >= digits:
                    break
                digit_count += 1
            truncans.append(char)

        #Round up
        whole_digits = len(str(int(abs(num))))
        decimal_places = digits - whole_digits

        if decimal_places < 0:
            multiplier = 10 ** (-decimal_places)
            rndupans = math.ceil(num / multiplier) * multiplier
        else:
            multiplier = 10 ** (decimal_places)
            rndupans = math.ceil(num * multiplier) / multiplier


        #Round down
        if decimal_places < 0:
            multiplier = 10 ** (-decimal_places)
            rnddwnans = math.floor(num / multiplier) * multiplier
        else:
            multiplier = 10 ** (decimal_places)
            rnddwnans = math.floor(num * multiplier) / multiplier

        #TTE
        if decimal_places < 0:
            multiplier = 10 ** (-decimal_places)
            tteans = round(num / multiplier) * multiplier
        else:
            tteans = round(num, decimal_places)


            lst = [("Method", "Result"),
                     ("Truncated", "".join(truncans)),
                    ("Round up", str(rndupans)),
                    ("Round down", str(rnddwnans)), 
                    ("R TTE", str(tteans))]

            total_rows = len(lst)
            total_columns = len(lst[0])

            for i in range(total_rows):
                for j in range(total_columns):
                    e = tk.Entry(self.window, width=18, fg='black', font=('Arial', 12, 'bold'), justify='center')
                    e.grid(row=i, column=j, padx=5, pady=5)
                    e.insert(tk.END, lst[i][j])
                    e.config(state='readonly')


class Binary_Window:
    def __init__(self, master):
        self.window = tk.Toplevel(master)
        self.window.title("Binary IEEE Window")
        self.window.geometry("380x260")
        self.window.configure(bg="white")
        
        num = simpledialog.askstring("Binary", "                     Input a number                     ", parent=self.window)
        if not num:
            self.window.destroy()
            return
            
        digits = simpledialog.askinteger("digits", "          Round to how many fractional digits?          ", parent=self.window)
        if digits is None:
            self.window.destroy()
            return

        num = num.strip()
        if "." in num:
            int_part, frac_part = num.split(".", 1)
        else:
            int_part, frac_part = num, ""

        #Truncate
        truncated_frac = frac_part[:digits]
        truncans = f"{int_part}.{truncated_frac}" if truncated_frac else int_part


        val = int(int_part, 2) if int_part else 0
        for i, char in enumerate(frac_part):
            if char == '1':
                val += 2 ** (-(i + 1))

        def float_to_bin(f_val, precision):
            i_val = int(f_val)
            f_frac = f_val - i_val
            i_bin = bin(i_val)[2:]
            f_bin = []
            curr = f_frac
            for _ in range(precision + 4):
                curr *= 2
                bit = int(curr)
                f_bin.append(str(bit))
                curr -= bit
            return i_bin, "".join(f_bin)

        multiplier = 2 ** digits

        #Round up
        rnd_up_val = math.ceil(val * multiplier) / multiplier
        ui, uf = float_to_bin(rnd_up_val, digits)
        rndupans = f"{ui}.{uf[:digits]}" if digits > 0 else ui

        #Round down
        rnd_down_val = math.floor(val * multiplier) / multiplier
        di, df = float_to_bin(rnd_down_val, digits)
        rnddwnans = f"{di}.{df[:digits]}" if digits > 0 else di

        #R TTE
        rnd_tte_val = round(val * multiplier) / multiplier
        ti, tf = float_to_bin(rnd_tte_val, digits)
        tteans = f"{ti}.{tf[:digits]}" if digits > 0 else ti

        lst = [
            ("Method", "Binary Result"),
            ("Truncated", truncans),
            ("Round up", rndupans),
            ("Round down", rnddwnans), 
            ("R TTE", tteans)
        ]

        total_rows = len(lst)
        total_columns = len(lst[0])

        for i in range(total_rows):
            for j in range(total_columns):
                e = tk.Entry(self.window, width=16, fg='blue', font=('Arial', 11, 'bold'), justify='center')
                e.grid(row=i, column=j, padx=5, pady=5)
                e.insert(tk.END, lst[i][j])
