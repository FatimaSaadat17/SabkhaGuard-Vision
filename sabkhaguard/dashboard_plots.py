"""Render the expanded experiment's training and holdout figures for the dashboard."""

import numpy as np
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure


TRAIN = "#a0d5bc"
HOLDOUT = "#22664e"
MUTED = "#53675d"
GRID = "#e2ebe4"


def season_labels(report):
    windows = report.get("training_windows", {"single_season": report["imagery"][-1:],
                                              "pooled_seasons": report["imagery"]})
    labels = {}
    for regime, seasons in windows.items():
        first, last = (seasons[index]["start"][:4] for index in (0, -1))
        labels[regime] = f"{last} only" if len(seasons) == 1 else f"{first}–{last}"
    return labels


def figure(width=6.3, height=3.2):
    chart = Figure(figsize=(width, height), layout="constrained")
    FigureCanvasAgg(chart)
    return chart


def style_axis(axis, grid="y"):
    axis.spines[["top", "right", "left"]].set_visible(False)
    axis.spines["bottom"].set_color(GRID)
    axis.tick_params(length=0, colors=MUTED, labelsize=9)
    axis.grid(axis=grid, color=GRID, linewidth=0.8)
    axis.set_axisbelow(True)


def training_loss(report):
    chart = figure()
    axis = chart.add_subplot()
    labels = season_labels(report)
    colors = {"single_season": "#687e73", "benchmark_seasons": "#b26728", "pooled_seasons": HOLDOUT}
    for regime, label in labels.items():
        loss = report[regime]["unet"]["training"]["mean_batch_loss_by_epoch"]
        axis.plot(np.arange(1, len(loss) + 1), loss, marker="o", markersize=3, color=colors[regime], label=label)
    style_axis(axis)
    axis.set(xlabel="Epoch", ylabel="Mean training batch loss")
    axis.legend(frameon=False, fontsize=9)
    return chart


def label_support(report):
    chart = figure()
    axis = chart.add_subplot()
    x = np.arange(2)
    for offset, partition, caption, color in ((-0.18, "train", "Training", TRAIN),
                                              (0.18, "holdout", "Holdout", HOLDOUT)):
        counts = [report["pixel_counts"][partition][name] for name in ("low", "high")]
        polygons = [report["polygon_counts_by_class"][partition][name] for name in ("low", "high")]
        bars = axis.bar(x + offset, counts, width=0.34, color=color, label=caption)
        axis.bar_label(bars, [f"{count:,} px\n{poly} polygons" for count, poly in zip(counts, polygons)],
                       fontsize=8, padding=3, color=MUTED)
    style_axis(axis)
    axis.set_yscale("log")
    largest = max(report["pixel_counts"]["train"].values())
    axis.set_ylim(1, largest * 4)
    axis.set_xticks(x, ["Low", "High"])
    axis.set_ylabel("Unique labeled locations (log scale)")
    axis.legend(loc="lower center", bbox_to_anchor=(0.5, 1.0), ncols=2, frameon=False, fontsize=9)
    return chart


def accuracy(report):
    chart = figure()
    axis = chart.add_subplot()
    labels = season_labels(report)
    regimes = list(labels)
    x = np.arange(len(regimes))
    for offset, partition, caption, color in ((-0.18, "train_metrics", "Training", TRAIN),
                                              (0.18, "metrics", "Holdout", HOLDOUT)):
        values = [report[regime]["unet"][partition]["accuracy"] for regime in regimes]
        bars = axis.bar(x + offset, values, width=0.34, color=color, label=caption)
        axis.bar_label(bars, [f"{value:.1%}" for value in values], fontsize=8, padding=3, color=MUTED)
    style_axis(axis)
    axis.set_ylim(0, 1.08)
    axis.set_xticks(x, [labels[regime] for regime in regimes])
    axis.set_ylabel("Accuracy against EAD labels")
    axis.legend(loc="lower center", bbox_to_anchor=(0.5, 1.0), ncols=2, frameon=False, fontsize=9)
    return chart


def confusion(report):
    chart = figure(width=5.2, height=4.1)
    axis = chart.add_subplot()
    matrix = np.asarray(report["pooled_seasons"]["unet"]["metrics"]["confusion_matrix"], dtype=int)
    totals = matrix.sum(axis=1, keepdims=True)
    rates = np.divide(matrix, totals, out=np.zeros_like(matrix, dtype=float), where=totals != 0)
    colors = LinearSegmentedColormap.from_list("sabkhaguard", ["#f3f7f4", HOLDOUT])
    image = axis.imshow(rates, vmin=0, vmax=1, cmap=colors)
    for row in range(2):
        for column in range(2):
            text_color = "white" if rates[row, column] > 0.55 else MUTED
            axis.text(column, row, f"{matrix[row, column]}\n{rates[row, column]:.1%}",
                      ha="center", va="center", color=text_color, fontsize=11, fontweight="bold")
    axis.set_xticks([0, 1], ["Low", "High"])
    axis.set_yticks([0, 1], ["Low", "High"])
    axis.set(xlabel="U-Net prediction", ylabel="EAD mapped label")
    axis.tick_params(length=0, colors=MUTED, labelsize=9)
    for spine in axis.spines.values():
        spine.set_visible(False)
    colorbar = chart.colorbar(image, ax=axis, shrink=0.76)
    colorbar.set_label("Share within each EAD class", color=MUTED, fontsize=9)
    colorbar.ax.tick_params(length=0, colors=MUTED, labelsize=8)
    colorbar.outline.set_visible(False)
    return chart


def save_plots(report, destination):
    for name, render in (("unet-loss", training_loss),
                         ("label-support", label_support),
                         ("unet-accuracy", accuracy),
                         ("unet-confusion", confusion)):
        render(report).savefig(destination / f"{name}.png", dpi=150, facecolor="white")
