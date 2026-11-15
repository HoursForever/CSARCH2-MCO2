import struct
import tkinter as tk
from tkinter import messagebox, simpledialog


class IEEEWindow:

  def __init__(self, master):
    self.master = master
    self.window = tk.Toplevel(master)
    self.window.title("IEEE754 Window")
    self.window.geometry("750x150")
    self.window.configure(bg="white")

    num = simpledialog.askfloat("Num", "                   Input a number                   ")
    if num is None:
      self.window.destroy()
      return

    try:
      [packed_bits] = struct.unpack(">Q", struct.pack(">d", num))

      binary_str = f"{packed_bits:064b}"

      sign = binary_str[0]
      exponent = binary_str[1:12]
      mantissa = binary_str[12:]
      spaced_binary = f"{sign} {exponent} {mantissa}"

      hex_representation = hex(packed_bits).upper()

      lst = [
          ("Method", "Result"),
          ("Binary", spaced_binary),
          ("Hex", str(hex_representation)),
      ]

      total_rows = len(lst)
      total_columns = len(lst[0])

      for i in range(total_rows):
        for j in range(total_columns):

          col_width = 70 if j == 1 else 10
          e = tk.Entry(
              self.window,
              width=col_width,
              fg="black",
              font=("Arial", 10, "bold"),
              justify="center",
          )
          e.grid(row=i, column=j, padx=5, pady=5)
          e.insert(tk.END, lst[i][j])
          e.config(state="readonly")

    except Exception as e:
      messagebox.showerror("Error", f"An error occurred: {e}")
      self.window.destroy()
