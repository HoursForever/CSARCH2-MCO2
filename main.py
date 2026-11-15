import tkinter as tk
from rounding import RoundingWindow
from IEEE import IEEEWindow
from arithmetic import arithmeticwindow


class MainWindow:
    def __init__(self, root):
        self.root = root
        self.root.title("CSARCH Group 5")
        self.root.geometry("300x150")
        self.root.configure(bg="white")

        button_frame = tk.Frame(root, bg="white")
        button_frame.pack(pady=10)


        Rtbtn1 = tk.Button(self.root, text="IEEE--", command=self.open_IEEE_window, bg="black", fg="white", width = 35)
        Rtbtn1.pack(pady=2)
        Rtbtn2 = tk.Button(self.root, text="Rounding--", command=self.open_rounding_window, bg="black", fg="white", width = 35)
        Rtbtn2.pack(pady=2)
        Rtbtn3 = tk.Button(self.root, text="Arithmetic--", command=self.open_arithmetic_window, bg="black", fg="white", width = 35)
        Rtbtn3.pack(pady=2)

    def open_rounding_window(self):
        RoundingWindow(self.root)

    def open_IEEE_window(self):
        IEEEWindow(self.root)

    def open_arithmetic_window(self):
        arithmeticwindow(self.root)

if __name__ == "__main__":
    root = tk.Tk()
    app = MainWindow(root)
    root.mainloop()




